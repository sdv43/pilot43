import type {
  MessageAssistant,
  MessageRun,
  ModelRunSettings,
} from "@pilot43/protocol"

import type { AgentContext } from "../../../context"
import type {
  ChatMessage,
  ChatToolCall,
  ChatToolDefinition,
  FinishReason,
  ModelAdapter,
} from "../../../models"
import type { Tool } from "../../../tools/types"

import { MessageRunStoppedError } from "../../../tools/errors"
import { persistRun, type RunContext } from "./persist-run"
import { UnfinishedReplyError } from "./provider-errors"

/**
 * Least time between saves of a streaming reply. Clients follow the stream
 * through `messageRunStreamed` notifications; saves only keep the stored run
 * close for a client that opens mid-stream.
 */
export const streamSaveIntervalMs = 1000

/** Least time between `messageRunStreamed` notifications of a reply. */
export const streamNotifyIntervalMs = 50

export interface AssistantReply {
  assistantMessage: MessageAssistant
  finishReason?: FinishReason
  toolCalls: ChatToolCall[]
}

interface ReplyRequest {
  adapter: ModelAdapter
  messages: ChatMessage[]
  modelSettings: ModelRunSettings
  tools: Tool[]
}

/**
 * Sends the conversation to the model and streams its reply into a new
 * message of the run. Throws when the provider did not finish the reply; the
 * partial message stays on the run.
 */
export async function streamReply(
  { ctx, messageRun, signal }: RunContext,
  { adapter, messages, modelSettings, tools }: ReplyRequest,
): Promise<AssistantReply> {
  const assistantMessage: MessageAssistant = {
    content: "",
    createdAt: Date.now(),
    id: crypto.randomUUID(),
    messageRunId: messageRun.id,
    role: "assistant",
    tools: [],
  }

  const config = {
    ...(tools.length > 0
      ? {
          tools: tools.map((tool): ChatToolDefinition => ({
            description: tool.definition.description,
            inputSchema: tool.inputSchema,
            name: tool.definition.name,
          })),
        }
      : {}),
    ...(modelSettings.reasoningEffort !== undefined
      ? { reasoningEffort: modelSettings.reasoningEffort }
      : {}),
    ...(modelSettings.thinking !== undefined
      ? { thinking: modelSettings.thinking }
      : {}),
    sessionId: messageRun.chatId,
    signal,
  }
  let toolCalls: ChatToolCall[] = []
  let finishReason: FinishReason | undefined
  let finished = false
  // Clients get the message with the first chunk (a full save), then follow
  // its text through throttled notifications.
  let isAnnounced = false
  let savedAt = 0

  const streamNotifier = createThrottle(() => {
    notifyMessageStreamed(ctx, messageRun, assistantMessage)
  }, streamNotifyIntervalMs)

  messageRun.assistantMessages.push(assistantMessage)

  try {
    for await (const chunk of adapter.chat(messages, config)) {
      if (chunk.content) {
        assistantMessage.content += chunk.content
      }

      if (chunk.thoughts) {
        assistantMessage.thoughts =
          (assistantMessage.thoughts ?? "") + chunk.thoughts
        assistantMessage.thinkingMs = Date.now() - assistantMessage.createdAt
      }

      if (chunk.reasoningDetails) {
        assistantMessage.reasoningDetails = chunk.reasoningDetails
      }

      if (chunk.usage?.completionTokens !== undefined) {
        assistantMessage.tokenCount = chunk.usage.completionTokens
      }

      if (chunk.usage?.promptTokens !== undefined) {
        assistantMessage.promptTokens = chunk.usage.promptTokens
      }

      if (
        messageRun.assistantMessages[0]?.id === assistantMessage.id &&
        chunk.usage?.promptTokens !== undefined
      ) {
        messageRun.userMessage.tokenCount = chunk.usage.promptTokens
      }

      if (chunk.toolCalls) {
        toolCalls = chunk.toolCalls
      }

      if (chunk.done) {
        finished = true
        finishReason = chunk.finishReason
        break
      }

      if (!isAnnounced) {
        isAnnounced = true
        savedAt = Date.now()
        await persistRun(ctx, messageRun)
        continue
      }

      streamNotifier.schedule()

      if (Date.now() - savedAt >= streamSaveIntervalMs) {
        savedAt = Date.now()
        messageRun.updatedAt = savedAt
        await ctx.store.updateMessageRun(messageRun)
      }
    }
  } finally {
    streamNotifier.cancel()
  }

  await persistRun(ctx, messageRun)

  // Some adapters end the stream quietly when the run is stopped.
  if (signal.aborted) {
    throw new MessageRunStoppedError()
  }

  // Don't present a partial reply (e.g. the connection dropped) as complete.
  if (!finished) {
    throw new UnfinishedReplyError()
  }

  return { assistantMessage, finishReason, toolCalls }
}

/**
 * Calls `fn` at most once per `intervalMs`; a call scheduled within the
 * interval runs at its end, so the latest state is always delivered.
 */
function createThrottle(fn: () => void, intervalMs: number) {
  let calledAt = 0
  let timer: ReturnType<typeof setTimeout> | undefined

  const call = () => {
    timer = undefined
    calledAt = Date.now()
    fn()
  }

  return {
    cancel() {
      clearTimeout(timer)
      timer = undefined
    },
    schedule() {
      if (timer !== undefined) {
        return
      }

      const wait = calledAt + intervalMs - Date.now()

      if (wait <= 0) {
        call()
      } else {
        timer = setTimeout(call, wait)
      }
    },
  }
}

function notifyMessageStreamed(
  ctx: AgentContext,
  messageRun: MessageRun,
  message: MessageAssistant,
) {
  ctx.notifier.notify({
    action: "messageRunStreamed",
    payload: {
      chatId: messageRun.chatId,
      message: {
        content: message.content,
        id: message.id,
        ...(message.thinkingMs !== undefined
          ? { thinkingMs: message.thinkingMs }
          : {}),
        ...(message.thoughts !== undefined
          ? { thoughts: message.thoughts }
          : {}),
      },
      messageRunId: messageRun.id,
    },
  })
}
