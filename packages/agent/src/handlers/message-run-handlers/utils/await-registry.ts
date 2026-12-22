import type { FollowupAnswer } from "@pilot43/protocol"

import { untilAborted } from "../../../tools/until-aborted"

/**
 * In-memory registry of pending follow-up question answers keyed by message
 * run id. When the model calls `ask_followup_question`, the generation loop
 * awaits the stored promise; resolving it (via `resolveMessageRunAnswer`) lets
 * the loop continue with the user's answer.
 *
 * Entries are only kept while a generation is paused waiting for an answer;
 * they are removed once the answer is provided or the run is aborted.
 */
const resolvers = new Map<string, (answer: MessageRunAnswer) => void>()

/** What the user submitted for a paused run. */
export interface MessageRunAnswer {
  /** Structured answers of the question form, if it was used. */
  answers?: FollowupAnswer[]
  /** Answer text sent to the model (or a continuation/approval keyword). */
  text: string
}

/**
 * Returns a promise that resolves with the user's answer for the given message
 * run id, registering the resolver so the offscreen handler can fulfil it when
 * the sidepanel submits an answer. Rejects with {@link MessageRunStoppedError}
 * when the run's signal is (or already was) aborted.
 */
export function waitForMessageRunAnswer(
  messageRunId: string,
  signal: AbortSignal,
): Promise<MessageRunAnswer> {
  return untilAborted(
    signal,
    () =>
      new Promise<MessageRunAnswer>((resolve) => {
        resolvers.set(messageRunId, resolve)
      }),
  ).finally(() => {
    resolvers.delete(messageRunId)
  })
}

/**
 * Resolves the pending answer promise for a message run, if one is waiting.
 * Returns whether a paused generation was found and resumed.
 */
export function resolveMessageRunAnswer(
  messageRunId: string,
  answer: MessageRunAnswer,
): boolean {
  const resolve = resolvers.get(messageRunId)
  if (!resolve) {
    return false
  }

  resolvers.delete(messageRunId)
  resolve(answer)
  return true
}
