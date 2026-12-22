import type { MessageRun } from "@pilot43/protocol"

import type { AgentContext } from "../../context"

import { abortMessageRunAndWait } from "./utils/abort-registry"
import { notifyMessageRunUpdated } from "./utils/notify"
import { isGeneratingStatus, syncChatWithRun } from "./utils/sync-chat"

/** Longest a stop waits for the generation loop to save the final state. */
const stopGracePeriodMs = 1000

export async function handleChatMessageRunStop(
  ctx: AgentContext,
  id: MessageRun["id"],
): Promise<void> {
  const runBeforeStop = await ctx.store.getMessageRunById(id)

  // Aborts the stream, running tools and pending questions. The loop saves the
  // stopped run itself; writing it here at the same time could replace that
  // with an older copy.
  let timer: ReturnType<typeof setTimeout> | undefined
  await Promise.race([
    abortMessageRunAndWait(id),
    new Promise<void>((resolve) => {
      timer = setTimeout(resolve, stopGracePeriodMs)
    }),
  ])
  clearTimeout(timer)

  // Finished runs (completed, failed or already stopped) keep their status.
  if (!runBeforeStop || !isGeneratingStatus(runBeforeStop.status)) {
    return
  }

  const messageRun = await ctx.store.getMessageRunById(id)
  if (!messageRun) {
    return
  }

  // No loop was active (e.g. it was lost with a previous agent instance), or
  // it is stuck in a call that ignores the abort.
  if (isGeneratingStatus(messageRun.status)) {
    messageRun.status = "stopped"
    messageRun.updatedAt = Date.now()
    await ctx.store.updateMessageRun(messageRun)
    await syncChatWithRun(ctx, messageRun.chatId, messageRun)
  }

  await ctx.store.updateChatTimestamp(messageRun.chatId, Date.now())
  notifyMessageRunUpdated(ctx, messageRun.chatId, messageRun.id)
}
