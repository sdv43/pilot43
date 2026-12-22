import type { MessageRun } from "@pilot43/protocol"

import type { AgentContext } from "../../context"

import { abortMessageRunAndWait } from "./utils/abort-registry"
import { invalidateHistorySummary } from "./utils/history-summary"

export async function handleChatMessageRunDelete(
  ctx: AgentContext,
  id: MessageRun["id"],
): Promise<void> {
  // A loop still writing the run would bring it back.
  await abortMessageRunAndWait(id)

  const run = await ctx.store.getMessageRunById(id)

  if (run) {
    await invalidateHistorySummary(ctx, run.chatId, id)
  }

  await ctx.store.deleteMessageRun(id)
}
