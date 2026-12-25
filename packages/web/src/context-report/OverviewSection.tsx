import type {
  ContextReportNavId,
  ContextReportSummary,
} from "@pilot43/protocol"

import { ChevronRightIcon, LayersIcon } from "lucide-react"

import { Badge } from "../app/components/Badge"
import { cn } from "../shared/cn"
import { formatCompactTokens } from "../shared/context-usage"
import { ContextWindowBar } from "../shared/ContextWindowBar"
import { formatTokenCount } from "../shared/format-tokens"
import s from "./report.module.css"
import { ReportState } from "./ReportState"
import { getWindowUsedClass } from "./section-helpers"
import { SectionHeader } from "./SectionHeader"
import { buildOverviewReportText } from "./utils"

export function OverviewSection({
  downloadName,
  onSelectNav,
  summary,
}: {
  downloadName: string
  onSelectNav: (navId: ContextReportNavId) => void
  summary: ContextReportSummary
}) {
  const hasWindow = summary.contextWindow !== null
  const thresholdPct = Math.round(summary.compactionThreshold * 100)
  const thresholdTokens = summary.contextWindow
    ? Math.round(summary.contextWindow * summary.compactionThreshold)
    : null

  return (
    <div className={s.sectionStack} data-testid="overview-section">
      <SectionHeader
        copyText={buildOverviewReportText(summary)}
        description={
          summary.hasMessages
            ? "What the next request will send, split by part."
            : undefined
        }
        downloadName={downloadName}
        overline="NEXT REQUEST"
        title="Context overview"
        tokensLabel={`${formatCompactTokens(summary.totalTokens)} tokens`}
      />

      {summary.hasMessages ? (
        <>
          <section
            className={s.windowSummaryCard}
            data-testid="overview-window-card"
          >
            <div className={s.windowTotalLine}>
              <span className={s.windowTotalValue}>
                {hasWindow
                  ? formatCompactTokens(summary.totalTokens)
                  : `~${formatCompactTokens(summary.totalTokens)}`}
              </span>
              <span className={s.windowTotalSuffix}>
                {summary.contextWindow
                  ? `/ ${formatTokenCount(summary.contextWindow)} window`
                  : "tokens"}
              </span>
              <span
                className={cn(
                  s.windowUsedText,
                  getWindowUsedClass(
                    summary.totalTokens,
                    summary.contextWindow,
                    s.windowUsedWarning,
                    s.windowUsedOver,
                    summary.compactionThreshold,
                  ),
                )}
              >
                {summary.percentOfWindow !== null
                  ? `${summary.percentOfWindow}% used`
                  : "Window unknown"}
              </span>
            </div>

            <ContextWindowBar
              categories={summary.categories}
              compactionThreshold={summary.compactionThreshold}
              contextWindow={summary.contextWindow}
              testId="overview-window-bar"
              totalTokens={summary.totalTokens}
              trackHeight={10}
            />
          </section>

          <div
            className={s.breakdownTable}
            data-testid="overview-breakdown-table"
          >
            <div className={s.breakdownHead}>
              <span className={s.fieldLabel}>CATEGORY</span>
              <span className={s.fieldLabel}>SHARE OF USED</span>
              <span className={`${s.fieldLabel} ${s.alignRight}`}>TOKENS</span>
              <span className={`${s.fieldLabel} ${s.alignRight}`}>
                % OF USED
              </span>
              <span aria-hidden="true" />
            </div>

            {summary.categories.map((category) => (
              <button
                key={category.id}
                className={s.breakdownRow}
                data-testid={`overview-row-${category.id}`}
                type="button"
                onClick={() => onSelectNav(category.id)}
              >
                <span className={s.catCell}>
                  <span
                    aria-hidden="true"
                    className={s.navDot}
                    style={{ backgroundColor: category.color }}
                  />
                  <span className={s.catLabel}>{category.label}</span>
                </span>
                <span className={s.shareTrack}>
                  <span
                    className={s.shareFill}
                    style={{
                      backgroundColor: category.color,
                      width: `${Math.min(100, Math.max(category.tokens > 0 ? 0.8 : 0, category.share * 100))}%`,
                    }}
                  />
                </span>
                <span className={`${s.numTokens} ${s.alignRight}`}>
                  {formatCompactTokens(category.tokens)}
                </span>
                <span className={`${s.numPercent} ${s.alignRight}`}>
                  {category.percent}%
                </span>
                <ChevronRightIcon aria-hidden="true" className={s.rowChevron} />
              </button>
            ))}
          </div>

          <div className={s.overviewCards}>
            <section className={s.infoCard}>
              <h3 className={s.infoCardTitle}>How parts are counted</h3>
              <p className={s.infoCardBody}>
                Estimated at about 4 characters per token and 1k per image, then
                scaled so the parts add up to the total.
              </p>
            </section>

            <section className={s.infoCard}>
              <div className={s.infoCardHeader}>
                <h3 className={s.infoCardTitle}>Auto-compaction</h3>
                <Badge tone={thresholdTokens !== null ? "success" : "neutral"}>
                  {thresholdTokens !== null
                    ? `Active · ${thresholdPct}%`
                    : "Off"}
                </Badge>
              </div>
              <p className={s.infoCardBody}>
                {thresholdTokens !== null
                  ? `Earlier messages are summarised once a request passes ${thresholdPct}% of the window (${formatTokenCount(thresholdTokens)} tokens).`
                  : "Auto-compaction is off because the context window is unknown. Set the window size to enable it."}
              </p>
            </section>
          </div>
        </>
      ) : (
        <div className={s.stateFill}>
          <ReportState
            actions={[
              {
                label: "View system prompt",
                onClick: () => onSelectNav("system"),
              },
              { label: "View tools", onClick: () => onSelectNav("tools") },
            ]}
            description={`The first request already carries ${formatCompactTokens(summary.totalTokens)} tokens: the system prompt and ${summary.toolCount} ${summary.toolCount === 1 ? "tool" : "tools"}. Messages, tool calls and attachments appear here after you send something.`}
            icon={<LayersIcon />}
            stateKey="empty-chat"
            title="No messages yet"
          />
        </div>
      )}
    </div>
  )
}
