import type {
  ContinuationPrompt,
  FollowupQuestion,
  MessageAssistantTool,
  MessageUserAnswer,
  ToolSource,
} from "@pilot43/protocol"

import {
  continuationAnswerContinue,
  parseToolApprovalAnswer,
  resolveToolPermission,
  setToolPermission,
  toolApprovalAnswers,
} from "@pilot43/protocol"

import type { ChatMessage } from "../../../models"
import type { Tool } from "../../../tools/types"

import { MessageRunStoppedError } from "../../../tools/errors"
import {
  resolveMessageRunAnswer,
  waitForMessageRunAnswer,
} from "./await-registry"
import { persistRun, type RunContext } from "./persist-run"

interface UserPromptOptions extends RunContext {
  /** Collects the user's answers for the live conversation. */
  userAnswers: ChatMessage[]
}

/**
 * Implements `ToolContext.askUser` and tool approval for the tool calls of one
 * round trip. Questions and approvals are shown one at a time so concurrent
 * tools never overwrite each other's pending prompt.
 */
export function createUserPrompts(options: UserPromptOptions): {
  askUser: (
    entry: MessageAssistantTool,
    question: FollowupQuestion,
  ) => Promise<string>
  requestApproval: (entry: MessageAssistantTool, tool: Tool) => Promise<boolean>
} {
  let queue: Promise<unknown> = Promise.resolve()

  function enqueue<T>(prompt: () => Promise<T>): Promise<T> {
    const result = queue.then(() => {
      // A prompt still queued when the run stops must not be shown.
      if (options.signal.aborted) {
        throw new MessageRunStoppedError()
      }

      return prompt()
    })
    queue = result.catch(() => undefined)
    return result
  }

  return {
    askUser: (entry, question) =>
      enqueue(() => askUser(options, entry, question)),
    requestApproval: async (entry, tool) => {
      const source = getToolSource(tool)
      const workspace = await options.ctx.store.getWorkspaceById(
        options.chat.workspaceId,
      )

      const permission = tool.definition.hidden
        ? "allow"
        : resolveToolPermission(
            workspace?.toolPermissions,
            source,
            tool.definition.name,
          )

      if (permission === "allow") {
        entry.approval = "allowed"
        return true
      }

      // Disabled after the run started: refuse without asking.
      if (permission === "disabled") {
        return false
      }

      return enqueue(() => askApproval(options, entry, tool, source))
    },
  }
}

/** Built-in tool or the MCP server a tool comes from. */
export function getToolSource(tool: Tool): ToolSource {
  return tool.definition.name.startsWith("mcp__") && tool.group
    ? { server: tool.group, type: "mcp" }
    : { type: "builtin" }
}

/**
 * Pauses the run until the user allows or denies a tool call set to "Ask".
 * "Always allow" also switches the tool to "Allow" in the workspace. A
 * message typed while waiting denies the call and is passed to the model as
 * the reason (shown as a user bubble). Throws {@link MessageRunStoppedError}
 * when the run is stopped while waiting.
 */
async function askApproval(
  { chat, ctx, messageRun, signal, userAnswers }: UserPromptOptions,
  entry: MessageAssistantTool,
  tool: Tool,
  source: ToolSource,
): Promise<boolean> {
  entry.status = "awaiting_approval"
  messageRun.toolApproval = {
    ...(source.type === "mcp" ? { server: source.server } : {}),
    toolCallId: entry.id ?? "",
    toolName: tool.definition.name,
  }
  messageRun.status = "awaiting_input"

  await persistRun(ctx, messageRun)

  let answer: string

  try {
    answer = (await waitForMessageRunAnswer(messageRun.id, signal)).text
  } finally {
    messageRun.toolApproval = null
  }

  if (signal.aborted) {
    throw new MessageRunStoppedError()
  }

  messageRun.status = "running"

  const { decision, feedback } = parseToolApprovalAnswer(answer)

  if (feedback) {
    messageRun.assistantMessages.push({
      content: feedback,
      createdAt: Date.now(),
      id: crypto.randomUUID(),
      messageRunId: messageRun.id,
      role: "user_answer",
    })
    userAnswers.push({ content: feedback, role: "user" })
  }

  if (decision === toolApprovalAnswers.alwaysAllow) {
    const workspace = await ctx.store.getWorkspaceById(chat.workspaceId)

    if (workspace) {
      await ctx.store.updateWorkspace({
        ...workspace,
        toolPermissions: setToolPermission(
          workspace.toolPermissions,
          source,
          tool.definition.name,
          "allow",
        ),
      })
    }
  }

  const approved =
    decision === toolApprovalAnswers.allowOnce ||
    decision === toolApprovalAnswers.alwaysAllow

  entry.approval = approved ? "approved" : "asked"
  await persistRun(ctx, messageRun)

  return approved
}

/**
 * Shows the question on the run (status `awaiting_input`) and pauses until the
 * user answers via `chatMessageRunAnswer`. The answer is persisted as a
 * {@link MessageUserAnswer} inside the run so it survives in history and is
 * rendered as a user bubble, and is collected in `userAnswers` for the live
 * conversation context. Throws {@link MessageRunStoppedError} when the run is
 * stopped while waiting.
 */
async function askUser(
  { ctx, messageRun, signal, userAnswers }: UserPromptOptions,
  entry: MessageAssistantTool,
  question: FollowupQuestion,
): Promise<string> {
  entry.result = { awaitingInput: true, ok: true, question: question.question }
  messageRun.followupQuestion = question
  messageRun.status = "awaiting_input"

  await persistRun(ctx, messageRun)

  let answer: string
  let answers: MessageUserAnswer["answers"]

  try {
    ;({ answers, text: answer } = await waitForMessageRunAnswer(
      messageRun.id,
      signal,
    ))
  } finally {
    messageRun.followupQuestion = null
  }

  if (signal.aborted) {
    throw new MessageRunStoppedError()
  }

  const userAnswer: MessageUserAnswer = {
    ...(answers ? { answers } : {}),
    id: crypto.randomUUID(),
    content: answer,
    createdAt: Date.now(),
    messageRunId: messageRun.id,
    role: "user_answer",
  }

  messageRun.assistantMessages.push(userAnswer)
  messageRun.status = "running"
  userAnswers.push({ content: answer, role: "user" })

  await persistRun(ctx, messageRun)

  return answer
}

/**
 * Pauses generation and asks the user whether to continue: after many tool
 * round trips in a row, or when a request to the provider failed. Sets the run
 * status to `awaiting_input` and surfaces a {@link ContinuationPrompt} so the
 * side panel shows a notice with Continue (and Stop). Throws
 * {@link MessageRunStoppedError} unless the user continues.
 *
 * Reuses the same answer registry as `ask_followup_question` so the existing
 * `chatMessageRunAnswer` action drives the resume.
 */
export async function requestContinuation(
  { ctx, messageRun, signal }: RunContext,
  prompt: ContinuationPrompt,
  /** Continue on our own after this many ms unless the user answers first. */
  autoContinueAfterMs?: number,
): Promise<void> {
  messageRun.continuationPrompt = prompt
  messageRun.status = "awaiting_input"

  await persistRun(ctx, messageRun)

  let answer: string
  let timer: ReturnType<typeof setTimeout> | undefined

  try {
    if (autoContinueAfterMs !== undefined) {
      timer = setTimeout(() => {
        // Resolves the pending wait below as if the user chose Continue.
        resolveMessageRunAnswer(messageRun.id, {
          text: continuationAnswerContinue,
        })
      }, autoContinueAfterMs)
    }

    answer = (await waitForMessageRunAnswer(messageRun.id, signal)).text
  } finally {
    clearTimeout(timer)
    messageRun.continuationPrompt = null
  }

  if (
    signal.aborted ||
    answer.trim().toLowerCase() !== continuationAnswerContinue
  ) {
    throw new MessageRunStoppedError()
  }

  messageRun.status = "running"
  await persistRun(ctx, messageRun)
}
