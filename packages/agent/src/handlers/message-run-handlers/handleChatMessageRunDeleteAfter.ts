import type { MessageRun } from "@pilot43/protocol"

import type { AgentContext } from "../../context"

import { abortMessageRunAndWait } from "./utils/abort-registry"
import { invalidateHistorySummary } from "./utils/history-summary"
import { notifyMessageRunUpdated } from "./utils/notify"

export async function handleChatMessageRunDeleteAfter(
  ctx: AgentContext,
  id: MessageRun["id"],
): Promise<void> {
  const target = await ctx.store.getMessageRunById(id)
  if (!target) {
    return
  }

  // Stop generations of the runs before deleting them: a loop that is still
  // winding down would write its run back.
  const runs = await ctx.store.getMessageRunsByChat(target.chatId)
  await Promise.all(
    runs
      .filter((run) => run.createdAt > target.createdAt)
      .map((run) => abortMessageRunAndWait(run.id)),
  )

  const deletedRuns = await ctx.store.deleteMessageRunsAfter(id)

  if (deletedRuns.length > 0) {
    // Drops a summary that covered any of the deleted runs.
    await invalidateHistorySummary(ctx, target.chatId)
    await ctx.store.updateChatTimestamp(target.chatId, Date.now())
    // Notify the sidepanel that the chat history changed so it re-fetches the
    // remaining runs. We reference the anchor run id for the notification.
    notifyMessageRunUpdated(ctx, target.chatId, target.id)
  }
}
