import type { MessageAssistant } from "@pilot43/protocol"

import type { ChatMessage } from "../../../models"
import type { RunContext } from "./persist-run"
import type { PreparedRun } from "./prepare-run"

import {
  buildConversationHistory,
  toConversationMessages,
} from "./chat-history"
import {
  charsPerToken,
  estimateMessagesTokens,
  estimateTextTokens,
  summariseChatHistory,
} from "./history-summary"

/** Failed attempts to summarise the history before a run stops trying. */
const maxSummaryFailures = 2

/** Share of the context window old tool results may take at most. */
export const toolResultsWindowShare = 0.3

export type Conversation = Awaited<ReturnType<typeof createConversation>>

/**
 * The messages sent to the model during a run, kept within its context
 * window.
 */
export async function createConversation(
  { chat, ctx, messageRun, signal }: RunContext,
  {
    adapter,
    contextWindow,
    prompts,
    summaryThreshold,
    systemPrompt,
    tools,
  }: PreparedRun,
) {
  const toolDefinitionTokens = estimateTextTokens(
    JSON.stringify(
      tools.map(({ definition, inputSchema }) => ({
        description: definition.description,
        inputSchema,
        name: definition.name,
      })),
    ),
  )
  // Set once summarising can't make the history smaller: old tool results of
  // this run are shortened too.
  let elideCurrentRun = false
  let summaryFailures = 0
  let messages = await buildHistory()
  // Tokens of the last request and its reply as the provider counted them, and
  // how many of `messages` they cover.
  let measured: undefined | { messageCount: number; tokens: number }

  async function buildHistory() {
    const runs = (await ctx.store.getMessageRunsByChat(chat.id)).map((run) =>
      run.id === messageRun.id ? messageRun : run,
    )

    return buildConversationHistory(
      systemPrompt,
      runs,
      (await ctx.store.getChatById(chat.id)) ?? chat,
      prompts,
      {
        elideCurrentRun,
        ...(contextWindow
          ? {
              maxToolResultCharacters: Math.floor(
                contextWindow * toolResultsWindowShare * charsPerToken,
              ),
            }
          : {}),
      },
    )
  }

  /** Estimated tokens of the next request. */
  function estimateRequestTokens() {
    return measured
      ? measured.tokens +
          estimateMessagesTokens(messages.slice(measured.messageCount))
      : estimateMessagesTokens(messages) + toolDefinitionTokens
  }

  /** Folds earlier runs into the chat's summary, if there are any left. */
  async function summariseEarlierRuns(): Promise<boolean> {
    if (summaryFailures >= maxSummaryFailures) {
      return false
    }

    const earlierRuns = (await ctx.store.getMessageRunsByChat(chat.id)).filter(
      ({ id }) => id !== messageRun.id,
    )

    try {
      return !!(await summariseChatHistory(ctx, {
        adapter,
        chatId: chat.id,
        contextWindow,
        keepRecent: true,
        notifyRunId: messageRun.id,
        prompts,
        runs: earlierRuns,
        signal,
      }))
    } catch (error) {
      if (signal.aborted) {
        throw error
      }

      // Without a summary the run goes on with the full history.
      summaryFailures += 1
      console.error("Error summarising chat history:", error)

      return false
    }
  }

  /**
   * Makes the history smaller: folds earlier runs into the chat's summary,
   * else shortens this run's old tool results. A long run may need it several
   * times, as its newer results grow old. Returns `false` when the history
   * can't get any smaller for now.
   */
  async function compact(): Promise<boolean> {
    const summarised = await summariseEarlierRuns()

    elideCurrentRun ||= !summarised

    const compacted = await buildHistory()

    if (
      !summarised &&
      estimateMessagesTokens(compacted) >= estimateMessagesTokens(messages)
    ) {
      return false
    }

    messages = compacted
    measured = undefined

    return true
  }

  return {
    compact,

    /** Compacts the history when the next request nears the context window. */
    async compactIfNeeded() {
      if (
        contextWindow &&
        estimateRequestTokens() > contextWindow * summaryThreshold
      ) {
        await compact()
      }
    },

    getMessages: (): ChatMessage[] => messages,

    /** Records the size of the last request, as counted by the provider. */
    recordUsage({ promptTokens, tokenCount = 0 }: MessageAssistant) {
      if (promptTokens !== undefined) {
        measured = {
          // The reply is the next message of the conversation.
          messageCount: messages.length + 1,
          tokens: promptTokens + tokenCount,
        }
      }
    },

    /** Adds a reply with its tool results and the user's answers to them. */
    addRoundTrip(reply: MessageAssistant, userAnswers: ChatMessage[]) {
      messages.push(
        ...toConversationMessages(reply, [], { withReasoning: true }),
        ...userAnswers,
      )
    },
  }
}
