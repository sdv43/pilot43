import type {
  Chat,
  FileAttachment,
  MessageAssistant,
  MessageAssistantTool,
  MessageRun,
  MessageUser,
  MessageUserAnswer,
  Prompt,
} from "@pilot43/protocol"

import {
  getBase64ByteLength,
  getToolResultImages,
  getUserMessageImageAttachments,
  replaceToolResultImages,
  serializeUserMessageContent,
} from "@pilot43/protocol"

import {
  type ChatAssistantMessage,
  type ChatMessage,
  type ChatToolCall,
  type ChatToolMessage,
  type ChatUserMessage,
} from "../../../models"
import { interruptedToolResult } from "../../../tools/runtime"

/**
 * Characters of tool results from earlier runs sent in full, counted from the
 * most recent. Larger results beyond it are replaced with a short note so long
 * chats don't resend every page and response they ever read.
 */
export const historyToolResultBudget = 60_000

/** Tool results shorter than this are always sent in full. */
export const minElidedToolResultLength = 1000

/** Characters an image returned by a tool counts as against the budget. */
const toolResultImageCost = 5000

/**
 * Tool calls whose results are shortened, with the characters kept. `0`
 * replaces the result with a note and drops its images.
 */
type ElidedTools = ReadonlyMap<MessageAssistantTool, number>

interface ConversationMessageOptions {
  elidedTools?: ElidedTools
  /** Send the reply's reasoning back (only while its run continues). */
  withReasoning?: boolean
}

export interface ConversationHistoryOptions {
  /**
   * Also shorten old tool results of the run being generated (the last one),
   * for a run that alone nears the context window.
   */
  elideCurrentRun?: boolean
  /**
   * Lowers {@link historyToolResultBudget} for models whose context window
   * could not hold that much.
   */
  maxToolResultCharacters?: number
}

/**
 * Messages sent to the model for the last of `messageRuns`. Runs covered by
 * the chat's history summary are replaced with the summary, which opens the
 * first run sent in full.
 */
export function buildConversationHistory(
  systemPrompt: string,
  messageRuns: MessageRun[],
  chat: Chat | undefined,
  prompts: Prompt[],
  {
    elideCurrentRun = false,
    maxToolResultCharacters = Infinity,
  }: ConversationHistoryOptions = {},
): ChatMessage[] {
  const summary = chat?.historySummary
  // The run being generated is always sent, even if a summary covers it.
  const coveredRunCount = summary
    ? Math.min(
        messageRuns.findIndex(({ id }) => id === summary.throughRunId) + 1,
        messageRuns.length - 1,
      )
    : 0
  const sentRuns = messageRuns.slice(Math.max(0, coveredRunCount))
  const elidedTools = getElidedTools(
    elideCurrentRun ? sentRuns : sentRuns.slice(0, -1),
    {
      budget: Math.min(historyToolResultBudget, maxToolResultCharacters),
      includesCurrentRun: elideCurrentRun,
    },
  )

  const conversation: ChatMessage[] = [
    {
      content: systemPrompt,
      role: "system",
    },
    ...sentRuns.flatMap((run, runIndex) => {
      // The run being generated is the last one; only its replies carry
      // their reasoning (an earlier run may have used another model).
      const withReasoning = runIndex === sentRuns.length - 1

      return [
        ...toConversationMessages(run.userMessage, prompts),
        ...sortByCreatedAt(run.assistantMessages).flatMap((entry) =>
          toConversationMessages(entry, prompts, {
            elidedTools,
            withReasoning,
          }),
        ),
      ]
    }),
  ]

  if (summary && coveredRunCount > 0 && conversation[1]?.role === "user") {
    conversation[1] = {
      ...conversation[1],
      content: `${formatHistorySummary(summary.content)}${conversation[1].content}`,
    }
  }

  // Add the todo list to the last user message, out of the (stable) system
  // message. It is added once per run: within a run the model follows the
  // list through its own `update_todo_list` calls, whose results echo it.
  // Refreshing it on every request would change an earlier message and
  // invalidate the provider's prompt cache.
  const todoList = chat?.todoList

  if (todoList && todoList.trim()) {
    const lastUserIndex = findLastIndex(
      conversation,
      (message) => message.role === "user",
    )

    if (lastUserIndex !== -1) {
      const now = new Date()
      const environmentBlock = `<environment>\n${`Current local date and time: ${now.toString()}. Current UTC date and time: ${now.toISOString()}.`}\n</environment>\n\n`
      const todoBlock = `<todo_list>\n${todoList.trim()}\n</todo_list>\n\n`

      conversation[lastUserIndex] = {
        ...conversation[lastUserIndex],
        content: `${environmentBlock}${todoBlock}${conversation[lastUserIndex].content}`,
      }
    }
  }

  return conversation
}

/** How the history summary opens the first message sent in full. */
export function formatHistorySummary(content: string) {
  return `<conversation_summary>\nThe earlier part of this conversation was summarised to save context:\n\n${content.trim()}\n</conversation_summary>\n\n`
}

function sortByCreatedAt<T extends { createdAt: number }>(entries: T[]): T[] {
  return entries.slice().sort((left, right) => left.createdAt - right.createdAt)
}

interface ElisionOptions {
  /** Characters of tool results sent in full. */
  budget: number
  /** Whether the last of `runs` is the one being generated. */
  includesCurrentRun: boolean
}

/**
 * Picks the tool calls whose results are shortened, with the characters kept
 * of each: walking back from the most recent call, results of at least
 * {@link minElidedToolResultLength} characters are replaced with a note once
 * the budget is used up.
 *
 * Results of the current run's last reply are new to the model, so they are
 * never dropped: together over the budget, each keeps an equal part of it.
 */
function getElidedTools(
  runs: MessageRun[],
  { budget, includesCurrentRun }: ElisionOptions,
): ElidedTools {
  const elided = new Map<MessageAssistantTool, number>()
  const replies = runs.flatMap((run) =>
    sortByCreatedAt(run.assistantMessages).filter(
      (entry) => entry.role === "assistant",
    ),
  )
  const newReply = includesCurrentRun
    ? sortByCreatedAt(runs.at(-1)?.assistantMessages ?? [])
        .filter((entry) => entry.role === "assistant")
        .at(-1)
    : undefined
  let used = 0

  if (newReply) {
    const newTools = newReply.tools.filter(({ result }) => result !== null)
    const kept = Math.max(
      minElidedToolResultLength,
      Math.floor(budget / newTools.length),
    )

    for (const { result } of newTools) {
      used += getToolResultSize(result ?? {})
    }

    if (used > budget) {
      for (const tool of newTools) {
        if (getToolResultText(tool.result ?? {}).length > kept) {
          elided.set(tool, kept)
        }
      }
    }
  }

  const seenTools = replies
    .filter((reply) => reply !== newReply)
    .flatMap((reply) => reply.tools)

  for (const tool of seenTools.reverse()) {
    if (tool.result === null) {
      continue
    }

    const size = getToolResultSize(tool.result)
    used += size

    if (used > budget && size >= minElidedToolResultLength) {
      elided.set(tool, 0)
    }
  }

  return elided
}

/** The result as sent to the model, without its images. */
function getToolResultText(result: Record<string, unknown>) {
  return JSON.stringify(
    getToolResultImages(result).length > 0
      ? replaceToolResultImages(result, () => "")
      : result,
  )
}

function getToolResultSize(result: Record<string, unknown>): number {
  return (
    getToolResultText(result).length +
    getToolResultImages(result).length * toolResultImageCost
  )
}

function getElidedToolResult(result: Record<string, unknown>, kept: number) {
  const ok = typeof result.ok === "boolean" ? { ok: result.ok } : {}

  if (kept > 0) {
    const text = getToolResultText(result)

    return {
      ...ok,
      partial: text.slice(0, kept),
      shortened: `Only the first ${kept} of ${text.length} characters of this result fit the context window. Ask for a smaller part if you need the rest.`,
    }
  }

  return {
    ...ok,
    elided: `This result of an earlier turn (${getToolResultSize(result)} characters) was removed to save context. Call the tool again if you need it.`,
  }
}

function findLastIndex<T>(items: T[], predicate: (item: T) => boolean): number {
  for (let index = items.length - 1; index >= 0; index -= 1) {
    if (predicate(items[index])) {
      return index
    }
  }
  return -1
}

export function toConversationMessages(
  message: MessageAssistant | MessageUser | MessageUserAnswer,
  prompts: Prompt[] = [],
  { elidedTools, withReasoning = false }: ConversationMessageOptions = {},
): ChatMessage[] {
  if (message.role === "user" || message.role === "user_answer") {
    // User answers to follow-up questions have no attachments; serialize them
    // as plain user content so the model sees them in the conversation.
    if (message.role === "user_answer") {
      return [{ content: message.content, role: "user" }]
    }
    return [toChatMessage(message, prompts)]
  }

  const toolCalls = message.tools.map((tool, toolIndex): ChatToolCall => ({
    arguments: JSON.stringify(tool.args ?? {}),
    id: getStoredToolCallId(message, toolIndex),
    name: tool.name,
  }))

  const reasoning =
    withReasoning && (message.reasoningDetails?.length || message.thoughts)
      ? {
          ...(message.reasoningDetails?.length
            ? { details: message.reasoningDetails }
            : {}),
          ...(message.thoughts ? { text: message.thoughts } : {}),
        }
      : undefined

  const assistantMessage: ChatAssistantMessage = {
    content: message.content,
    role: "assistant",
    ...(toolCalls.length > 0 ? { toolCalls } : {}),
    ...(reasoning ? { reasoning } : {}),
  }

  const toolMessages = message.tools.map((tool, toolIndex): ChatToolMessage => {
    // Providers refuse a tool call without a result, e.g. one cut off when the
    // extension was reloaded.
    const result = tool.result ?? interruptedToolResult
    const kept = elidedTools?.get(tool)

    return {
      content: JSON.stringify(
        kept !== undefined
          ? getElidedToolResult(result, kept)
          : replaceToolResultImages(
              result,
              (images) =>
                `${images.length} ${images.length === 1 ? "image" : "images"}, attached in the next user message`,
            ),
      ),
      role: "tool",
      toolCallId: getStoredToolCallId(message, toolIndex),
      toolName: tool.name,
    }
  })

  const imagesMessage = toToolImagesMessage(message, elidedTools)

  return [
    assistantMessage,
    ...toolMessages,
    ...(imagesMessage ? [imagesMessage] : []),
  ]
}

/**
 * Tool messages can't carry images with every provider, so images returned by
 * the tool calls (see `ToolResultImage`) follow them as one user message.
 */
function toToolImagesMessage(
  message: MessageAssistant,
  elidedTools?: ElidedTools,
): ChatUserMessage | undefined {
  const lines: string[] = []
  const images: FileAttachment[] = []

  message.tools.forEach((tool, toolIndex) => {
    const toolImages =
      elidedTools?.get(tool) === 0 ? [] : getToolResultImages(tool.result)

    if (toolImages.length === 0) {
      return
    }

    const callId = getStoredToolCallId(message, toolIndex)
    lines.push(
      `- \`${tool.name}\` (call ${callId}): ${toolImages.length} ${toolImages.length === 1 ? "image" : "images"}`,
    )
    toolImages.forEach((image, imageIndex) => {
      images.push({
        content: image.data,
        mediaType: image.mimeType,
        name: `${tool.name}-${imageIndex + 1}.${image.mimeType.split("/")[1]}`,
        size: getBase64ByteLength(image.data),
        type: "file",
      })
    })
  })

  if (images.length === 0) {
    return undefined
  }

  return {
    content: `Images returned by the tool calls above, in order:\n${lines.join("\n")}`,
    images,
    role: "user",
  }
}

function getStoredToolCallId(
  message: MessageAssistant,
  toolIndex: number,
): string {
  return message.tools[toolIndex]?.id ?? `${message.id}-tool-${toolIndex}`
}

// Convert stored messages into the flattened chat format expected by the model.
// User messages with attachments are serialized as an attachment registry plus
// a user request body that can reference attachments by id. Image files are also
// passed through the model-specific multimodal fields.
function toChatMessage(
  message: MessageAssistant | MessageUser,
  prompts: Prompt[] = [],
): ChatMessage {
  if (message.role !== "user") {
    return { content: message.content, role: message.role }
  }

  const imageAttachments = getUserMessageImageAttachments(message)

  return {
    content: serializeUserMessageContent(message, prompts),
    role: "user",
    ...(imageAttachments.length > 0 ? { images: imageAttachments } : {}),
  }
}
