import type { Chat, MessageRun, ModelRunSettings } from "@pilot43/protocol"

import { getToolLimitPromptMessage } from "@pilot43/protocol"

import type { AgentContext } from "../../../context"
import type { ChatMessage } from "../../../models"
import type { ModelProvider } from "../../../storage"
import type { Conversation } from "./conversation"
import type { PreparedRun } from "./prepare-run"
import type { AssistantReply } from "./stream-reply"

import { MessageRunStoppedError } from "../../../tools/errors"
import { executeToolCalls } from "../../../tools/runtime"
import { maxConsecutiveToolRoundTrips } from "../../const"
import {
  registerAbortController,
  unregisterAbortController,
} from "./abort-registry"
import { createConversation } from "./conversation"
import { persistRun, type RunContext } from "./persist-run"
import { prepareRun } from "./prepare-run"
import { createRepeatedToolCallGuard } from "./repeated-tool-calls"
import { requestReply } from "./request-reply"
import { isGeneratingStatus } from "./sync-chat"
import { createUserPrompts, requestContinuation } from "./user-prompts"

/**
 * Generates the reply of a run and saves how it ended: completed, stopped or
 * failed. Whatever ends the run early is thrown by the loop and handled here.
 */
export async function generateResponse(
  ctx: AgentContext,
  chatId: Chat["id"],
  messageRunId: MessageRun["id"],
  modelName: string,
  provider: ModelProvider,
  modelSettings: ModelRunSettings = {},
) {
  const abortController = new AbortController()
  const signal = registerAbortController(messageRunId, abortController)
  let messageRun: MessageRun | undefined

  try {
    messageRun = await ctx.store.getMessageRunById(messageRunId)
    if (!messageRun) {
      throw new Error("Message run not found")
    }

    keepStoppedOnAbort(messageRun, signal)

    const chat = await ctx.store.getChatById(chatId)
    if (!chat) {
      throw new Error("Chat not found")
    }

    await runAgentLoop(
      { chat, ctx, messageRun, signal },
      provider,
      modelName,
      modelSettings,
    )

    messageRun.status = "completed"
    await persistRun(ctx, messageRun)
  } catch (error) {
    messageRun ??= await ctx.store.getMessageRunById(messageRunId)

    if (messageRun) {
      const isStopped =
        signal.aborted || error instanceof MessageRunStoppedError

      removeEmptyReply(messageRun)
      messageRun.status = isStopped ? "stopped" : "failed"
      messageRun.error = isStopped
        ? null
        : error instanceof Error
          ? error.message
          : "Unknown error"

      await persistRun(ctx, messageRun)
    }
  } finally {
    unregisterAbortController(messageRunId, abortController)
  }
}

/**
 * Asks the model for replies and runs the tools it calls until it replies
 * without calling any. Throws {@link MessageRunStoppedError} when the run is
 * stopped.
 */
async function runAgentLoop(
  run: RunContext,
  provider: ModelProvider,
  modelName: string,
  modelSettings: ModelRunSettings,
) {
  const { ctx, messageRun, signal } = run

  throwIfStopped(signal)
  messageRun.status = "running"
  messageRun.startedAt = Date.now()
  await persistRun(ctx, messageRun)

  const prepared = await prepareRun(run, provider, modelName)
  const conversation = await createConversation(run, prepared)
  const repeatedToolCallGuard = createRepeatedToolCallGuard()
  // Tool round trips (and the calls they made) since the user last sent a
  // message or confirmed the run may continue.
  let toolRoundTrips = 0
  let toolCallsInRow = 0

  while (true) {
    throwIfStopped(signal)

    // After many tool round trips in a row, pause and ask the user whether to
    // keep going. Continuing allows another full batch of round trips.
    if (toolRoundTrips >= maxConsecutiveToolRoundTrips) {
      await requestContinuation(run, {
        kind: "tool_limit",
        message: getToolLimitPromptMessage(toolCallsInRow),
        toolCallCount: toolCallsInRow,
      })
      toolRoundTrips = 0
      toolCallsInRow = 0
    }

    await conversation.compactIfNeeded()

    const reply = await requestReply(run, {
      conversation,
      modelSettings,
      prepared,
      provider,
    })
    const { assistantMessage, finishReason, toolCalls } = reply

    conversation.recordUsage(assistantMessage)

    if (finishReason === "length") {
      assistantMessage.truncated = true
    }

    if (toolCalls.length === 0) {
      // Models may end silently once their tools did the work, but a run
      // without any text or tool call has nothing to show.
      if (!assistantMessage.truncated && !hasOutput(messageRun)) {
        throw new Error("The model returned an empty reply.")
      }

      return
    }

    await runToolCalls(run, {
      conversation,
      prepared,
      rejectCall: repeatedToolCallGuard.nextRound(toolCalls),
      reply,
    })
    toolRoundTrips += 1
    toolCallsInRow += toolCalls.length
  }
}

interface ToolRoundTrip {
  conversation: Conversation
  prepared: PreparedRun
  rejectCall: ReturnType<
    ReturnType<typeof createRepeatedToolCallGuard>["nextRound"]
  >
  reply: AssistantReply
}

/** Runs the tool calls of a reply and adds them to the conversation. */
async function runToolCalls(
  run: RunContext,
  { conversation, prepared, rejectCall, reply }: ToolRoundTrip,
) {
  const { chat, ctx, messageRun, signal } = run
  const { assistantMessage, toolCalls } = reply
  // Answers the user gives to tools during this round trip. They follow the
  // assistant message and its tool results in the conversation.
  const userAnswers: ChatMessage[] = []
  const { askUser, requestApproval } = createUserPrompts({
    ...run,
    userAnswers,
  })

  await persistRun(ctx, messageRun)

  const { stopped } = await executeToolCalls(
    toolCalls,
    prepared.tools,
    assistantMessage,
    {
      askUser,
      chatId: chat.id,
      messageRunId: messageRun.id,
      onToolUpdate: () => persistRun(ctx, messageRun),
      outputTruncated: assistantMessage.truncated,
      policy: ctx.toolset.policy,
      rejectCall,
      requestApproval,
      signal,
      store: ctx.store,
    },
  )

  if (stopped) {
    throw new MessageRunStoppedError()
  }

  await persistRun(ctx, messageRun)
  conversation.addRoundTrip(assistantMessage, userAnswers)
}

function throwIfStopped(signal: AbortSignal) {
  if (signal.aborted) {
    throw new MessageRunStoppedError()
  }
}

/**
 * Once the run is stopped, saves made while the loop winds down must not mark
 * it as generating again.
 */
function keepStoppedOnAbort(messageRun: MessageRun, signal: AbortSignal) {
  signal.addEventListener(
    "abort",
    () => {
      if (isGeneratingStatus(messageRun.status)) {
        messageRun.status = "stopped"
      }
    },
    { once: true },
  )
}

/** Whether the run has any text or tool call to show. */
function hasOutput(messageRun: MessageRun) {
  return messageRun.assistantMessages.some(
    (entry) =>
      entry.role === "assistant" &&
      (entry.content.trim() || entry.tools.length > 0),
  )
}

/** Drops the message of a request that ended before the model sent anything. */
function removeEmptyReply(messageRun: MessageRun) {
  const last = messageRun.assistantMessages.at(-1)

  if (
    last?.role === "assistant" &&
    !last.content &&
    !last.thoughts &&
    last.tools.length === 0
  ) {
    messageRun.assistantMessages.pop()
  }
}
