import type {
  ContextReportAttachmentItem,
  ContextReportAttachmentsSection,
  ContextReportCategoryId,
  ContextReportImagesSection,
  ContextReportMessagesSection,
  ContextReportNavId,
  ContextReportSummary,
  ContextReportSystemSection,
  ContextReportToolResultsSection,
  ContextReportToolsSection,
} from "@pilot43/protocol"

import {
  contextReportCategories,
  contextReportChatNotFoundMessage,
} from "@pilot43/protocol"

import { formatCompactTokens } from "../shared/context-usage"
import { formatTokenCount } from "../shared/format-tokens"

export type SystemPromptMode = "by-source" | "raw"
export type SourceTextMode = "inner" | "raw"
export type ToolResultView = "asSent" | "original"
export type MessageFilter = "all" | "assistant" | "summary" | "user"

export function formatByteSize(bytes: number): string {
  if (bytes < 1024) {
    return `${bytes} B`
  }

  const kb = bytes / 1024
  return `${Number.isInteger(kb) ? kb.toFixed(0) : kb.toFixed(1)} KB`
}

export { formatCompactTokens }

/** Kept for callers/tests that use the original name. */
export function formatCompactAmount(count: number): string {
  return formatCompactTokens(count)
}

export function formatCharCount(count: number): string {
  return count.toLocaleString("en-US")
}

/** Local `HH:mm` timestamp for "Snapshot from 12:14". */
export function formatSnapshotTime(timestamp: number): string {
  const date = new Date(timestamp)
  const hours = String(date.getHours()).padStart(2, "0")
  const minutes = String(date.getMinutes()).padStart(2, "0")

  return `${hours}:${minutes}`
}

export function formatWindowLabel(contextWindow: null | number | undefined) {
  return contextWindow
    ? `${formatTokenCount(contextWindow)} window`
    : "Window unknown"
}

export function stripUserRequestWrapper(text: string): string {
  return text
    .replace(/^<userRequest>\s*\n/, "")
    .replace(/\n?\s*<\/userRequest>$/, "")
}

export function matchesQuery(
  query: string,
  ...fields: (null | string | undefined)[]
): boolean {
  const needle = query.trim().toLowerCase()

  if (!needle) {
    return true
  }

  return fields.some((field) => field?.toLowerCase().includes(needle))
}

export function truncateCallId(id: string): string {
  return id.length > 12 ? `${id.slice(0, 8)}…` : id
}

export function formatJsonForDisplay(text: string): string {
  try {
    return JSON.stringify(JSON.parse(text), null, 2)
  } catch {
    return text
  }
}

/** Single-line compact JSON for the small Input arguments box. */
export function formatArgsCompact(text: string): string {
  try {
    return JSON.stringify(JSON.parse(text))
  } catch {
    return text.replace(/\s+/g, " ").trim()
  }
}

export function getWorkspaceSettingsUrl(
  baseUrl: string,
  workspaceId: string,
): string {
  return new URL(
    `sidepanel.html#/settings/workspaces/${encodeURIComponent(workspaceId)}`,
    baseUrl,
  ).toString()
}

export function getMcpSettingsUrl(baseUrl: string): string {
  return new URL("sidepanel.html#/settings/mcp", baseUrl).toString()
}

export function isChatNotFoundError(error: unknown): boolean {
  return (
    error instanceof Error &&
    error.message.includes(contextReportChatNotFoundMessage)
  )
}

const categoryColorById = new Map(
  contextReportCategories.map((category) => [category.id, category.color]),
)

export function getCategoryColor(id: ContextReportCategoryId): string {
  return categoryColorById.get(id) ?? "#52525b"
}

export interface PartNavEntry {
  color?: string
  id: ContextReportNavId
  label: string
  kind: "category" | "source"
  tokens: number
}

/** Sidebar/picker order: System prompt (+ sources), then the other six parts. */
export function getPartNavEntries(
  summary: ContextReportSummary,
): PartNavEntry[] {
  const byId = new Map(
    summary.categories.map((category) => [category.id, category]),
  )
  const system = byId.get("system")
  const entries: PartNavEntry[] = []

  if (system) {
    entries.push({
      color: system.color,
      id: "system",
      kind: "category",
      label: system.label,
      tokens: system.tokens,
    })
  }

  for (const source of summary.systemSources) {
    entries.push({
      id: `source:${source.id}`,
      kind: "source",
      label: source.title,
      tokens: source.tokens,
    })
  }

  const restOrder: ContextReportCategoryId[] = [
    "tool-results",
    "tools",
    "messages",
    "attachments",
    "images",
    "draft",
  ]
  for (const id of restOrder) {
    const category = byId.get(id)
    if (category) {
      entries.push({
        color: category.color,
        id: category.id,
        kind: "category",
        label: category.label,
        tokens: category.tokens,
      })
    }
  }

  return entries
}

export function describeSystemSources(
  sources: readonly { kind: "base" | "skills" | "tool" | "workspace" }[],
): string {
  const parts: string[] = []
  if (sources.some((source) => source.kind === "base")) {
    parts.push("base instructions")
  }
  const toolCount = sources.filter((source) => source.kind === "tool").length
  if (toolCount > 0) {
    parts.push(`${toolCount} MCP ${toolCount === 1 ? "server" : "servers"}`)
  }
  if (sources.some((source) => source.kind === "skills")) {
    parts.push("the skills catalog")
  }
  if (sources.some((source) => source.kind === "workspace")) {
    parts.push("the workspace")
  }

  if (parts.length === 0) {
    return `${sources.length} sources`
  }
  if (parts.length === 1) {
    return parts[0] ?? ""
  }

  return `${parts.slice(0, -1).join(", ")} and ${parts.at(-1)}`
}

export function buildOverviewReportText(summary: ContextReportSummary): string {
  const thresholdPct = Math.round(summary.compactionThreshold * 100)
  const lines = [
    `Context report — ${summary.chatTitle}`,
    `Model: ${summary.modelName}${summary.contextWindow ? ` · ${formatTokenCount(summary.contextWindow)} window` : " · window unknown"}`,
    summary.contextWindow
      ? `Next request: ${formatCompactTokens(summary.totalTokens)} / ${formatTokenCount(summary.contextWindow)} tokens (${summary.percentOfWindow ?? 0}% of window, ${formatCompactTokens(summary.freeTokens ?? 0)} free)`
      : `Next request: ~${formatCompactTokens(summary.totalTokens)} tokens (window unknown)`,
    "",
    "Breakdown:",
  ]

  for (const category of summary.categories) {
    lines.push(
      `- ${category.label}: ${formatCompactTokens(category.tokens)} tokens (${category.percent}% of used)`,
    )
  }

  if (summary.contextWindow) {
    const thresholdTokens = Math.round(
      summary.contextWindow * summary.compactionThreshold,
    )
    lines.push(
      "",
      `Auto-compaction: Active · ${thresholdPct}% — earlier messages are summarised once a request passes ${thresholdPct}% of the window (${formatTokenCount(thresholdTokens)} tokens).`,
    )
  } else {
    lines.push(
      "",
      `Auto-compaction: Off — set the model's context window to enable it (threshold ${thresholdPct}%).`,
    )
  }

  lines.push(
    "",
    "How parts are counted: estimated at about 4 characters per token and 1k per image, then scaled so the parts add up to the total.",
  )

  return lines.join("\n")
}

export function buildSystemReportText(
  section: ContextReportSystemSection,
): string {
  return section.text
}

export function buildToolResultsReportText(
  section: ContextReportToolResultsSection,
): string {
  const header = [
    `Tool calls & results (~${formatCompactTokens(section.tokens)} tokens, ${section.totalCount} calls, ${section.shortenedCount} shortened)`,
    `Call arguments ${formatCompactTokens(section.argsTokens)} · results as sent ${formatCompactTokens(section.resultsTokens)}`,
    "",
  ]
  const blocks = section.items.map((item, index) =>
    [
      `=== ${index + 1}. ${item.name} (${item.sourceLabel}) ===`,
      `tool_call_id: ${item.toolCallId} · run ${item.runIndex + 1}${item.elision !== "none" ? " · shortened" : ""}`,
      "",
      "Input arguments:",
      item.argsText,
      "",
      "Result as sent:",
      item.asSentResult,
    ].join("\n"),
  )

  return [...header, ...blocks].join("\n\n")
}

export function buildToolsReportText(
  section: ContextReportToolsSection,
): string {
  const blocks = section.groups.map((group) => {
    const tools = group.tools.map(
      (tool) =>
        `### ${tool.name} (~${formatCompactTokens(tool.tokens)} tokens)\n${tool.description}\n\n${tool.schemaJson}`,
    )

    return `## ${group.title} (${formatCompactTokens(group.tokens)} tokens, ${group.tools.length} tools)\n\n${tools.join("\n\n")}`
  })

  return `Tools & schemas (${section.toolCount} tools, ~${formatCompactTokens(section.tokens)} tokens)\n\n${blocks.join("\n\n")}`
}

export function buildMessagesReportText(
  section: ContextReportMessagesSection,
  filter: MessageFilter = "all",
): string {
  const items = section.items.filter(
    (item) => filter === "all" || item.bucket === filter,
  )
  const blocks = items.map((item) => {
    const parts = [
      `[${item.roleLabel}] ${item.runLabel} (${formatCompactTokens(item.tokens)} tokens)`,
      item.contentText || item.reasoningText || "",
    ]
    if (item.footerNote) {
      parts.push(item.footerNote)
    }

    return parts.join("\n")
  })

  return blocks.join("\n\n")
}

export function buildAttachmentsReportText(
  section: ContextReportAttachmentsSection,
): string {
  const textItems = section.items.filter((item) => item.typeLabel !== "Image")
  const body = textItems.map((item) => item.xmlText).join("\n\n")

  return (
    body ||
    `No ${section.scope === "draft" ? "draft" : "sent"} text attachments in context.`
  )
}

export function buildImagesReportText(
  section: ContextReportImagesSection,
): string {
  const items = section.items.map(
    (image, index) =>
      `${index + 1}. ${image.name} — ${image.sourceLabel} · ${image.mediaType} · ${formatByteSize(image.sizeBytes)} · ~${formatCompactTokens(image.tokens)} tokens`,
  )

  return [
    `Images: ${section.count} (~${formatCompactTokens(section.tokens)} tokens estimated, ~${formatCompactTokens(section.tokensPerImage)} tokens per image local estimate)`,
    "",
    ...items,
  ].join("\n")
}

/* ---------------- Report-wide search (screens 12–13) ---------------- */

export interface ReportSearchSources {
  draft?: ContextReportAttachmentsSection
  images?: ContextReportImagesSection
  messages?: ContextReportMessagesSection
  sentAttachments?: ContextReportAttachmentsSection
  system?: ContextReportSystemSection
  toolResults?: ContextReportToolResultsSection
  tools?: ContextReportToolsSection
}

export interface SearchMatch {
  itemId?: string
  key: string
  snippet: string
  sourceMode?: SourceTextMode
  targetNavId: ContextReportNavId
  title: string
}

export interface SearchResultGroup {
  color: string
  label: string
  matches: SearchMatch[]
  partId: ContextReportCategoryId
}

export interface ReportSearchResult {
  groupCount: number
  groups: SearchResultGroup[]
  query: string
  totalMatches: number
}

export function makeSnippet(
  text: string,
  query: string,
  beforeChars = 44,
  afterChars = 92,
): string {
  const flat = text.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ")
  const needle = query.trim().toLowerCase()
  if (!needle) {
    return flat.slice(0, beforeChars + afterChars)
  }

  const index = flat.toLowerCase().indexOf(needle)
  if (index === -1) {
    return flat.slice(0, beforeChars + afterChars)
  }

  const start = Math.max(0, index - beforeChars)
  const end = Math.min(flat.length, index + query.trim().length + afterChars)

  return `${start > 0 ? "…" : ""}${flat.slice(start, end)}${end < flat.length ? "…" : ""}`
}

export function buildHighlightParts(
  text: string,
  query: string,
): { hit: boolean; start: number; text: string }[] {
  const needle = query.trim().toLowerCase()
  if (!needle || !text) {
    return text ? [{ hit: false, start: 0, text }] : []
  }

  const parts: { hit: boolean; start: number; text: string }[] = []
  const lower = text.toLowerCase()
  let cursor = 0

  while (cursor < text.length) {
    const index = lower.indexOf(needle, cursor)
    if (index === -1) {
      parts.push({ hit: false, start: cursor, text: text.slice(cursor) })
      break
    }
    if (index > cursor) {
      parts.push({
        hit: false,
        start: cursor,
        text: text.slice(cursor, index),
      })
    }
    parts.push({
      hit: true,
      start: index,
      text: text.slice(index, index + needle.length),
    })
    cursor = index + needle.length
  }

  return parts
}

function findSnippetIn(
  query: string,
  candidates: (null | string | undefined)[],
): null | string {
  const needle = query.trim().toLowerCase()
  for (const candidate of candidates) {
    if (candidate && candidate.toLowerCase().includes(needle)) {
      return makeSnippet(candidate, query)
    }
  }

  return null
}

function buildAttachmentMatches(
  items: readonly ContextReportAttachmentItem[],
  query: string,
  targetNavId: ContextReportNavId,
): SearchMatch[] {
  const matches: SearchMatch[] = []
  for (const item of items) {
    if (item.typeLabel === "Image") {
      continue
    }
    const snippet = findSnippetIn(query, [
      item.xmlText,
      item.title,
      item.subtitle,
    ])
    if (snippet !== null) {
      matches.push({
        itemId: item.id,
        key: item.id,
        snippet,
        targetNavId,
        title: item.title,
      })
    }
  }

  return matches
}

/** Searches the text of every loaded part and groups hits by part. */
export function searchContextReport(
  query: string,
  sources: ReportSearchSources,
): ReportSearchResult {
  const trimmed = query.trim()
  const matchesByPart = new Map<ContextReportCategoryId, SearchMatch[]>()

  if (trimmed) {
    if (sources.toolResults) {
      const matches: SearchMatch[] = []
      for (const item of sources.toolResults.items) {
        const resultSnippet = findSnippetIn(trimmed, [item.asSentResult])
        const argsSnippet = findSnippetIn(trimmed, [item.argsText])
        const nameHit = matchesQuery(trimmed, item.name, item.sourceLabel)

        if (argsSnippet !== null) {
          matches.push({
            itemId: item.id,
            key: `${item.id}-args`,
            snippet: argsSnippet,
            targetNavId: "tool-results",
            title: `${item.name} · arguments`,
          })
        } else if (resultSnippet !== null) {
          matches.push({
            itemId: item.id,
            key: `${item.id}-result`,
            snippet: resultSnippet,
            targetNavId: "tool-results",
            title: `${item.name} · result`,
          })
        } else if (nameHit) {
          matches.push({
            itemId: item.id,
            key: `${item.id}-name`,
            snippet: makeSnippet(
              `${item.sourceLabel}: ${item.argsText}`,
              item.name,
            ),
            targetNavId: "tool-results",
            title: `${item.name} · call`,
          })
        }
      }
      matchesByPart.set("tool-results", matches)
    }

    if (sources.tools) {
      const matches: SearchMatch[] = []
      for (const group of sources.tools.groups) {
        for (const tool of group.tools) {
          const descSnippet = findSnippetIn(trimmed, [tool.description])
          const schemaSnippet = findSnippetIn(trimmed, [tool.schemaJson])
          const nameHit = matchesQuery(trimmed, tool.name)

          if (descSnippet !== null) {
            matches.push({
              itemId: tool.name,
              key: `${group.id}:${tool.name}`,
              snippet: descSnippet,
              targetNavId: "tools",
              title: tool.name,
            })
          } else if (schemaSnippet !== null) {
            matches.push({
              itemId: tool.name,
              key: `${group.id}:${tool.name}`,
              snippet: schemaSnippet,
              targetNavId: "tools",
              title: `${tool.name} · schema`,
            })
          } else if (nameHit) {
            matches.push({
              itemId: tool.name,
              key: `${group.id}:${tool.name}`,
              snippet: makeSnippet(
                `${tool.sourceLabel} · ${tool.shortDescription}`,
                tool.name,
              ),
              targetNavId: "tools",
              title: tool.name,
            })
          }
        }
      }
      matchesByPart.set("tools", matches)
    }

    if (sources.messages) {
      const matches: SearchMatch[] = []
      for (const item of sources.messages.items) {
        const snippet = findSnippetIn(trimmed, [
          item.contentText,
          item.reasoningText,
        ])
        if (snippet !== null) {
          matches.push({
            itemId: item.id,
            key: item.id,
            snippet,
            targetNavId: "messages",
            title: `${item.roleLabel} · ${item.runLabel}`,
          })
        }
      }
      matchesByPart.set("messages", matches)
    }

    if (sources.sentAttachments) {
      matchesByPart.set(
        "attachments",
        buildAttachmentMatches(
          sources.sentAttachments.items,
          trimmed,
          "attachments",
        ),
      )
    }

    if (sources.images) {
      const matches: SearchMatch[] = []
      for (const image of sources.images.items) {
        if (matchesQuery(trimmed, image.name, image.title, image.sourceLabel)) {
          matches.push({
            itemId: image.id,
            key: image.id,
            snippet: `${image.sourceLabel} · ~${formatCompactTokens(image.tokens)} tokens`,
            targetNavId: "images",
            title: image.name,
          })
        }
      }
      matchesByPart.set("images", matches)
    }

    if (sources.draft) {
      matchesByPart.set(
        "draft",
        buildAttachmentMatches(sources.draft.items, trimmed, "draft"),
      )
    }

    if (sources.system) {
      const matches: SearchMatch[] = []
      for (const source of sources.system.sources) {
        const innerHit = findSnippetIn(trimmed, [source.innerText])
        const rawHit = findSnippetIn(trimmed, [source.rawText, source.title])
        if (innerHit !== null) {
          matches.push({
            itemId: source.id,
            key: `${source.id}-inner`,
            snippet: innerHit,
            sourceMode: "inner",
            targetNavId: `source:${source.id}`,
            title: source.title,
          })
        } else if (rawHit !== null) {
          matches.push({
            itemId: source.id,
            key: `${source.id}-raw`,
            snippet: rawHit,
            sourceMode: "raw",
            targetNavId: `source:${source.id}`,
            title: source.title,
          })
        }
      }
      matchesByPart.set("system", matches)
    }
  }

  const groups: SearchResultGroup[] = []
  for (const category of contextReportCategories) {
    const matches = matchesByPart.get(category.id) ?? []
    if (matches.length > 0) {
      groups.push({
        color: category.color,
        label:
          category.id === "images" && sources.images && sources.images.count > 0
            ? `Images (${sources.images.count})`
            : category.id === "images"
              ? "Images"
              : category.label,
        matches,
        partId: category.id,
      })
    }
  }

  return {
    groupCount: groups.length,
    groups,
    query: trimmed,
    totalMatches: groups.reduce(
      (total, group) => total + group.matches.length,
      0,
    ),
  }
}
