import type {
  Chat,
  MessageUser,
  ModelProviderModel,
  Workspace,
} from "./entities"

export const contextReportFileName = "context-report.html"

/** Error message thrown by the backend when a report's chat was deleted. */
export const contextReportChatNotFoundMessage = "Chat not found"

/** BroadcastChannel name for draft snapshots shared from the side panel. */
export const contextReportChannelName = "pilot43-context-report"

export const contextReportCategoryIds = [
  "tool-results",
  "tools",
  "messages",
  "attachments",
  "images",
  "draft",
  "system",
] as const

export type ContextReportCategoryId = (typeof contextReportCategoryIds)[number]

export interface ContextReportCategoryStyle {
  color: string
  id: ContextReportCategoryId
  label: string
}

/** Fixed display order of the seven context parts (bars and lists). */
export const contextReportCategories: readonly ContextReportCategoryStyle[] = [
  { color: "#d97706", id: "tool-results", label: "Tool calls & results" },
  { color: "#2563eb", id: "tools", label: "Tools & schemas" },
  { color: "#15a34a", id: "messages", label: "Messages & summary" },
  { color: "#0891b2", id: "attachments", label: "Attachments in chat" },
  { color: "#e11d48", id: "images", label: "Images" },
  { color: "#52525b", id: "draft", label: "Draft & attachments" },
  { color: "#a21caf", id: "system", label: "System prompt" },
]

export type ContextReportDraft = Pick<
  MessageUser,
  "attachmentReferences" | "attachments" | "commandReference" | "content"
>

export interface ContextReportModelRef {
  contextWindow?: number
  name: ModelProviderModel["name"]
  providerId: ModelProviderModel["providerId"]
}

export interface ContextReportQuery {
  chatId: Chat["id"] | null
  draft?: ContextReportDraft
  model: ContextReportModelRef
  /** Per-tool switches for an unsaved chat; saved chats use `chat.settings`. */
  toolsState?: Record<string, boolean>
  workspaceId?: Workspace["id"]
}

export interface ContextReportSystemSourceSummary {
  cardTitle: string
  /** Character count of `innerText`. */
  chars: number
  id: string
  kind: "base" | "skills" | "tool" | "workspace"
  percentOfSystem: number
  /** Share of the system prompt (0..1), computed from normalized tokens. */
  shareOfSystem: number
  /** Tokens of the block as sent, normalized to the system category total. */
  tokens: number
  title: string
  tag: string
}

export interface ContextReportCategorySummary {
  color: string
  id: ContextReportCategoryId
  /** Number of underlying items (sources, tools, calls, images, …). */
  itemCount: number
  label: string
  /** Share of the estimated used context (0..1), for bar widths. */
  share: number
  tokens: number
  /** Integer share of the used context in percent (all rows sum to 100). */
  percent: number
}

export interface ContextReportSummary {
  categories: ContextReportCategorySummary[]
  /** Share of context window above which auto-compaction runs (e.g. 0.8). */
  compactionThreshold: number
  contextWindow: null | number
  freeTokens: null | number
  /** False on a chat with no messages and no tool calls yet. */
  hasMessages: boolean
  isGenerating: boolean
  isHigh: boolean
  /** True while earlier history is being summarised. */
  isSummarising: boolean
  measured: boolean
  modelName: string
  /** Integer percent of the window used; exceeds 100 when over the window. */
  percentOfWindow: null | number
  /** Share of context window used (0..1), or null when unknown. */
  windowUsedShare: null | number
  systemSources: ContextReportSystemSourceSummary[]
  systemTokens: number
  /** Estimated tokens of the next request (the sum of category tokens). */
  totalTokens: number
  toolCount: number
  workspaceName: null | string
  chatTitle: string
  workspaceId: null | Workspace["id"]
}

export interface ContextReportSystemSource extends ContextReportSystemSourceSummary {
  editableLabel: string
  innerText: string
  note: string
  rawText: string
  serverKey: string
  sourceTypeLabel: string
  wrapperOpen: null | string
}

export interface ContextReportSystemSection {
  chars: number
  sources: ContextReportSystemSource[]
  text: string
  tokens: number
  type: "system"
}

export interface ContextReportToolCallItem {
  argsText: string
  argsTokens: number
  asSentResult: string
  asSentTokens: number
  createdAt: number
  elision: "elided" | "none" | "partial"
  id: string
  imagesCount: number
  imagesDropped: boolean
  isInterrupted: boolean
  /** Characters of the original result kept in the model payload, if trimmed. */
  keptChars: null | number
  name: string
  originalResult: string
  originalTokens: number
  runId: string
  runIndex: number
  sourceLabel: string
  status: null | string
  subtitle: string
  toolCallId: string
  totalTokens: number
}

export interface ContextReportToolResultsSection {
  argsTokens: number
  budgetChars: number
  items: ContextReportToolCallItem[]
  resultsTokens: number
  shortenedCount: number
  tokens: number
  totalCount: number
  type: "tool-results"
}

export interface ContextReportToolItem {
  description: string
  name: string
  schemaJson: string
  shortDescription: string
  sourceLabel: string
  tokens: number
}

export interface ContextReportToolGroup {
  cardLabel: string
  id: string
  title: string
  tokens: number
  tools: ContextReportToolItem[]
}

export interface ContextReportToolsSection {
  groups: ContextReportToolGroup[]
  tokens: number
  toolCount: number
  type: "tools"
}

export interface ContextReportMessageItem {
  attachmentsTokens: null | number
  bucket: "assistant" | "summary" | "user"
  contentText: string
  createdAt: number
  footerNote: null | string
  id: string
  kind:
    "assistant" | "context" | "summary" | "tool-images" | "user" | "user_answer"
  reasoningText: null | string
  roleLabel: string
  runLabel: string
  subtitle: string
  title: string
  tokens: number
}

export interface ContextReportMessagesSection {
  assistantTokens: number
  items: ContextReportMessageItem[]
  summaryTokens: number
  tokens: number
  type: "messages"
  userTokens: number
}

export interface ContextReportAttachmentItem {
  contextLabel: string
  id: string
  note: string
  sizeBytes: number
  subtitle: string
  title: string
  tokens: number
  typeLabel: string
  xmlText: string
}

export interface ContextReportAttachmentsSection {
  draftTokens: number
  hasDraft: boolean
  items: ContextReportAttachmentItem[]
  scope: "draft" | "sent"
  sentTokens: number
  tokens: number
  type: "attachments"
}

export interface ContextReportImageItem {
  dataUrl: string
  id: string
  mediaType: string
  name: string
  sizeBytes: number
  sourceLabel: string
  title: string
  tokens: number
}

export interface ContextReportImagesSection {
  count: number
  items: ContextReportImageItem[]
  tokens: number
  tokensPerImage: number
  type: "images"
}

export type ContextReportSectionData =
  | ContextReportAttachmentsSection
  | ContextReportImagesSection
  | ContextReportMessagesSection
  | ContextReportSystemSection
  | ContextReportToolResultsSection
  | ContextReportToolsSection

export interface ContextReportSectionMap {
  attachments: ContextReportAttachmentsSection
  draft: ContextReportAttachmentsSection
  images: ContextReportImagesSection
  messages: ContextReportMessagesSection
  system: ContextReportSystemSection
  "tool-results": ContextReportToolResultsSection
  tools: ContextReportToolsSection
}

export type ContextReportSectionKey = keyof ContextReportSectionMap

/** Selected entry in the inspector's left sidebar. */
export type ContextReportNavId =
  "overview" | `source:${string}` | ContextReportSectionKey

/**
 * `section` query parameter value: `overview`, `system`, `system/<sourceId>` or
 * one of the part keys. Returned unencoded so `URLSearchParams` encodes it.
 */
export function formatContextReportSectionParam(navId: ContextReportNavId) {
  return navId.startsWith("source:")
    ? `system/${navId.slice("source:".length)}`
    : navId
}

export function parseContextReportSectionParam(
  param: null | string,
): ContextReportNavId {
  if (!param || param === "overview") {
    return "overview"
  }

  if (param.startsWith("system/")) {
    const sourceId = param.slice("system/".length)

    return sourceId ? `source:${sourceId}` : "system"
  }

  if (
    (
      [
        "system",
        "tool-results",
        "tools",
        "messages",
        "attachments",
        "images",
        "draft",
      ] as const
    ).includes(param as ContextReportSectionKey)
  ) {
    return param as ContextReportSectionKey
  }

  return "overview"
}

export interface ContextReportDraftSnapshot {
  chatId: Chat["id"] | null
  draft: ContextReportDraft
  model?: ContextReportModelRef
  toolsState: Record<string, boolean>
}

export type ContextReportChannelMessage =
  | (ContextReportDraftSnapshot & {
      panelId: string
      type: "snapshot"
      workspaceId?: string
    })
  | {
      chatId: Chat["id"] | null
      panelId: string
      requestId: string
      type: "hello"
      workspaceId?: string
    }
