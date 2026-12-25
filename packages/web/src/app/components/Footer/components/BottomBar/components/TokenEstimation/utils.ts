import type { ContextReportSummary } from "@pilot43/protocol"

import {
  formatCompactTokens,
  getWindowUsageInfo,
} from "../../../../../../../shared/context-usage"
import { formatTokenCount } from "../../../../../../../shared/format-tokens"

export function formatEstimate(
  estimate: number,
  isApproximate: boolean,
): string {
  return `${isApproximate ? "~" : ""}${formatTokenCount(estimate)}`
}

/** Share of the context window used for the footer ring, or null when unknown. */
export function getContextUsage(
  estimate: number,
  contextWindow: number | undefined,
) {
  if (!contextWindow) {
    return null
  }

  const percent = Math.min(100, Math.round((estimate / contextWindow) * 100))

  return { isHigh: percent >= 80, percent }
}

export function formatWindowUsedLabel(percentOfWindow: null | number): string {
  return percentOfWindow !== null
    ? `${percentOfWindow}% used`
    : "Window unknown"
}

export type UsedLabelTone = "muted" | "normal" | "over" | "warning"

export function getUsedLabelTone(
  totalTokens: number,
  contextWindow: null | number | undefined,
  compactionThreshold = 0.8,
): UsedLabelTone {
  const usage = getWindowUsageInfo(
    totalTokens,
    contextWindow,
    compactionThreshold,
  )

  if (!usage.isWindowKnown) {
    return "muted"
  }
  if (usage.isOverWindow) {
    return "over"
  }
  return usage.isHigh ? "warning" : "normal"
}

export type PopoverNotice =
  | { kind: "danger" | "info" | "warning"; text: string }
  | { kind: "hint"; text: string }

/**
 * Text block directly under the context window bar: compaction hint, active
 * summarising notice, over-window error, threshold warning, or unknown-window hint.
 */
export function getPopoverNotice(
  summary: Pick<
    ContextReportSummary,
    "compactionThreshold" | "contextWindow" | "isSummarising" | "totalTokens"
  >,
): PopoverNotice {
  const usage = getWindowUsageInfo(
    summary.totalTokens,
    summary.contextWindow,
    summary.compactionThreshold,
  )

  if (summary.isSummarising) {
    return {
      kind: "info",
      text: "Summarising earlier messages… Token counts will update when it finishes.",
    }
  }

  if (usage.isOverWindow && usage.contextWindow !== null) {
    return {
      kind: "danger",
      text: `${formatCompactTokens(usage.overTokens)} over the window. Remove attachments or start a new chat to send.`,
    }
  }

  if (usage.isHigh) {
    return {
      kind: "warning",
      text: `Above ${usage.thresholdPct}%. Earlier messages will be summarised before the next request.`,
    }
  }

  if (!usage.isWindowKnown) {
    return {
      kind: "hint",
      text: "Set the window size to see how full it is and to enable auto-compaction.",
    }
  }

  return {
    kind: "hint",
    text: `Earlier messages are summarised at ${usage.thresholdPct}%`,
  }
}
