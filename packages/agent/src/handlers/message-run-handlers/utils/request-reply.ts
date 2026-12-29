import type { MessageRun, ModelRunSettings } from "@pilot43/protocol"

import { getProviderRetryPromptMessage } from "@pilot43/protocol"

import type { ModelProvider } from "../../../storage"
import type { Conversation } from "./conversation"
import type { RunContext } from "./persist-run"
import type { PreparedRun } from "./prepare-run"

import { isContextOverflowError } from "./history-summary"
import {
  getProviderRetryDelay,
  getRetryableProviderError,
  maxProviderRetries,
} from "./provider-errors"
import { type AssistantReply, streamReply } from "./stream-reply"
import { requestContinuation } from "./user-prompts"

/**
 * Times a request refused as too long is sent again after compacting the
 * history (summarising, then shortening tool results).
 */
const maxContextOverflowRetries = 2

interface RequestReplyOptions {
  conversation: Conversation
  modelSettings: ModelRunSettings
  prepared: PreparedRun
  provider: ModelProvider
}

/**
 * Gets the model's next reply. A request that does not fit the context window
 * is sent again with a smaller history, and one that failed for a passing
 * reason after a pause. Throws when the reply can't be had.
 */
export async function requestReply(
  run: RunContext,
  { conversation, modelSettings, prepared, provider }: RequestReplyOptions,
): Promise<AssistantReply> {
  let contextOverflows = 0
  let everReplied = false
  let failedAttempts = 0

  while (true) {
    try {
      return await streamReply(run, {
        adapter: prepared.adapter,
        messages: conversation.getMessages(),
        modelSettings,
        tools: prepared.tools,
      })
    } catch (error) {
      if (run.signal.aborted) {
        throw error
      }

      everReplied = everReplied || hasReplied(run.messageRun)

      // The context window may be unknown or wrong, so the request can be too
      // long even though the history is compacted ahead of it.
      if (
        isContextOverflowError(error) &&
        contextOverflows < maxContextOverflowRetries
      ) {
        contextOverflows += 1
        removeFailedReply(run.messageRun)

        if (await conversation.compact()) {
          continue
        }
      }

      failedAttempts += 1
      await pauseBeforeRetry(run, provider, error, failedAttempts, everReplied)
    }
  }
}

/**
 * Pauses the run until the failed request may be sent again: on its own after
 * a delay, up to {@link maxProviderRetries} times. After that the user decides
 * when a rate limit or overload has passed. Throws the error when retrying is
 * of no use.
 */
async function pauseBeforeRetry(
  run: RunContext,
  provider: ModelProvider,
  error: unknown,
  attempt: number,
  everReplied: boolean,
) {
  const failure = getRetryableProviderError(error)
  const isAutomatic = attempt <= maxProviderRetries

  if (
    !failure ||
    // Without any reply in the run (partial replies of failed attempts are
    // removed) the address is likely wrong or the server not running, which
    // the user should see right away.
    (failure.kind === "connection" && !everReplied) ||
    // The error itself says more than another pause.
    (!isAutomatic &&
      (failure.kind === "connection" || failure.kind === "server_error"))
  ) {
    throw error
  }

  removeFailedReply(run.messageRun)

  const delayMs = getProviderRetryDelay(attempt, failure.retryAfterMs)

  await requestContinuation(
    run,
    {
      kind: "rate_limit",
      message: getProviderRetryPromptMessage(provider.name, failure.kind),
      ...(isAutomatic
        ? {
            attempt,
            maxAttempts: maxProviderRetries,
            retryAt: Date.now() + delayMs,
          }
        : {}),
    },
    isAutomatic ? delayMs : undefined,
  )
}

/** Whether the model produced anything in the run so far. */
function hasReplied(messageRun: MessageRun) {
  return messageRun.assistantMessages.some(
    (entry) =>
      entry.role === "assistant" &&
      (entry.content || entry.thoughts || entry.tools.length > 0),
  )
}

/**
 * Drops the assistant message of a request that failed, with any text already
 * streamed, so the retry's reply takes its place instead of following it.
 */
function removeFailedReply(messageRun: MessageRun) {
  const last = messageRun.assistantMessages.at(-1)

  if (last?.role === "assistant" && last.tools.length === 0) {
    messageRun.assistantMessages.pop()
  }
}
