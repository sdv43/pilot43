import type {
  ContextReportChannelMessage,
  ContextReportDraft,
  ContextReportModelRef,
  ContextReportNavId,
  ContextReportQuery,
} from "@pilot43/protocol"

import {
  contextReportFileName,
  formatContextReportSectionParam,
  parseContextReportSectionParam,
} from "@pilot43/protocol"

/**
 * Key-safe projection of a draft: keeps text and attachment sizes so edits
 * refetch, without JSON-hashing megabytes of base64 or page snapshots on
 * every render.
 */
function draftKey(draft: ContextReportDraft | undefined) {
  if (!draft) {
    return null
  }

  return {
    attachmentReferences: draft.attachmentReferences ?? null,
    attachments: draft.attachments.map((attachment) => {
      if (attachment.type === "file") {
        return [
          attachment.type,
          attachment.name,
          attachment.mediaType,
          attachment.size,
          attachment.content.length,
          attachment.content.slice(0, 24),
        ]
      }
      if (attachment.type === "page-content") {
        return [
          attachment.type,
          attachment.id,
          attachment.title ?? "",
          (attachment.textContent ?? attachment.content ?? "").length,
        ]
      }
      return [
        attachment.type,
        attachment.uniqueKey,
        attachment.title,
        attachment.content.length,
      ]
    }),
    commandReference: draft.commandReference ?? null,
    content: draft.content,
  }
}

/** Primitive `queryKey` parts shared by summary and section queries. */
export function contextReportQueryKeyParts(query: ContextReportQuery) {
  return [
    query.chatId,
    query.workspaceId ?? null,
    query.model.providerId,
    query.model.name,
    query.model.contextWindow ?? null,
    query.toolsState ?? null,
    draftKey(query.draft),
  ] as const
}

export interface ContextReportUrlParams {
  chatId: null | string
  model: ContextReportModelRef
  navId?: ContextReportNavId
  panelId?: null | string
  workspaceId?: null | string
}

export function buildContextReportUrl(
  baseUrl: string,
  {
    chatId,
    model,
    navId = "overview",
    panelId,
    workspaceId,
  }: ContextReportUrlParams,
): string {
  const url = new URL(contextReportFileName, baseUrl)

  if (chatId) {
    url.searchParams.set("chatId", chatId)
  }
  if (workspaceId) {
    url.searchParams.set("workspaceId", workspaceId)
  }
  if (panelId) {
    url.searchParams.set("panelId", panelId)
  }
  url.searchParams.set("model", model.name)
  url.searchParams.set("providerId", model.providerId)
  if (model.contextWindow) {
    url.searchParams.set("contextWindow", String(model.contextWindow))
  }
  url.searchParams.set("section", formatContextReportSectionParam(navId))

  return url.toString()
}

export interface ParsedContextReportUrl {
  chatId: null | string
  model: ContextReportModelRef
  navId: ContextReportNavId
  panelId?: string
  workspaceId?: string
}

export function parseContextReportUrl(search: string): ParsedContextReportUrl {
  const params = new URLSearchParams(search)
  const chatId = params.get("chatId") || null
  const workspaceId = params.get("workspaceId") || undefined
  const panelId = params.get("panelId") || undefined
  const contextWindowParam = Number(params.get("contextWindow"))
  const contextWindow =
    Number.isFinite(contextWindowParam) && contextWindowParam > 0
      ? contextWindowParam
      : undefined

  return {
    chatId,
    model: {
      name: params.get("model") ?? "",
      providerId: params.get("providerId") ?? "",
      ...(contextWindow ? { contextWindow } : {}),
    },
    navId: parseContextReportSectionParam(params.get("section")),
    ...(panelId ? { panelId } : {}),
    ...(workspaceId ? { workspaceId } : {}),
  }
}

export function isContextReportChannelMessage(
  value: unknown,
): value is ContextReportChannelMessage {
  if (typeof value !== "object" || value === null || !("type" in value)) {
    return false
  }

  const candidate = value as {
    chatId?: unknown
    draft?: unknown
    panelId?: unknown
    requestId?: unknown
    type?: unknown
    toolsState?: unknown
    workspaceId?: unknown
  }

  if (
    typeof candidate.panelId !== "string" ||
    (candidate.workspaceId !== undefined &&
      typeof candidate.workspaceId !== "string")
  ) {
    return false
  }

  if (candidate.type === "hello") {
    return "chatId" in candidate && typeof candidate.requestId === "string"
  }

  return (
    candidate.type === "snapshot" &&
    "chatId" in candidate &&
    typeof candidate.draft === "object" &&
    candidate.draft !== null &&
    typeof candidate.toolsState === "object" &&
    candidate.toolsState !== null
  )
}

export interface ContextReportBridgeAddress {
  chatId?: null | string
  panelId?: string
  workspaceId?: string
}

/**
 * Matches snapshots by panel identity (and workspace when set) so a report
 * follows its composer into a newly created chat; falls back to `chatId` only
 * for report URLs opened without a `panelId`.
 */
export function matchesContextReportSnapshot(
  subscriber: ContextReportBridgeAddress,
  message: Extract<ContextReportChannelMessage, { type: "snapshot" }>,
): boolean {
  if (subscriber.panelId) {
    if (message.panelId !== subscriber.panelId) {
      return false
    }
  } else if (message.chatId !== (subscriber.chatId ?? null)) {
    return false
  }

  return (
    !subscriber.workspaceId || message.workspaceId === subscriber.workspaceId
  )
}

export function shouldReplyToContextReportHello(
  publisher: ContextReportBridgeAddress & { panelId: string },
  message: Extract<ContextReportChannelMessage, { type: "hello" }>,
): boolean {
  return (
    message.panelId === publisher.panelId &&
    (!publisher.workspaceId || message.workspaceId === publisher.workspaceId)
  )
}
