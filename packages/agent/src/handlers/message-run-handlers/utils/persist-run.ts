import type { Chat, MessageRun } from "@pilot43/protocol"

import type { AgentContext } from "../../../context"

import { notifyMessageRunUpdated } from "./notify"
import { syncChatWithRun } from "./sync-chat"

/** A run being generated, shared by the parts of the generation loop. */
export interface RunContext {
  chat: Chat
  ctx: AgentContext
  /** The run as the loop sees it; saved with {@link persistRun}. */
  messageRun: MessageRun
  /** Aborted when the run is stopped. */
  signal: AbortSignal
}

/** Saves the run, keeps its chat in step and tells the clients. */
export async function persistRun(ctx: AgentContext, messageRun: MessageRun) {
  messageRun.updatedAt = Date.now()

  if (
    messageRun.completedAt === undefined &&
    (messageRun.status === "completed" ||
      messageRun.status === "failed" ||
      messageRun.status === "stopped")
  ) {
    messageRun.completedAt = messageRun.updatedAt
  }

  await ctx.store.updateMessageRun(messageRun)
  await syncChatWithRun(ctx, messageRun.chatId, messageRun)
  notifyMessageRunUpdated(ctx, messageRun.chatId, messageRun.id)
}
