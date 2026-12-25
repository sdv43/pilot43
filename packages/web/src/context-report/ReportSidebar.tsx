import type {
  ContextReportNavId,
  ContextReportSummary,
} from "@pilot43/protocol"

import { LayersIcon, SlidersHorizontalIcon } from "lucide-react"

import { Button } from "../app/components/Button"
import { formatCompactTokens } from "../shared/context-usage"
import { ContextWindowBar } from "../shared/ContextWindowBar"
import { formatTokenCount } from "../shared/format-tokens"
import s from "./report.module.css"
import { getPartNavEntries } from "./utils"

export function ReportSidebar({
  navId,
  onOpenWindowSettings,
  onSelectNav,
  summary,
}: {
  navId: ContextReportNavId
  onOpenWindowSettings?: () => void
  onSelectNav: (navId: ContextReportNavId) => void
  summary: ContextReportSummary | undefined
}) {
  if (!summary) {
    return null
  }

  const partEntries = getPartNavEntries(summary)

  return (
    <aside aria-label="Context report sections" className={s.sidebar}>
      <div className={s.sideSummary}>
        <p className={s.sideOverline}>NEXT REQUEST</p>
        <div className={s.sideUsageRow}>
          <span className={s.sideUsageMain}>
            {summary.contextWindow
              ? `${formatCompactTokens(summary.totalTokens)} / ${formatTokenCount(summary.contextWindow)}`
              : `~${formatCompactTokens(summary.totalTokens)} tokens`}
          </span>
          {summary.contextWindow ? (
            <span className={s.sideUsagePercent}>
              {summary.percentOfWindow ?? 0}% of window
            </span>
          ) : (
            <span className={s.sideUsageUnknown}>Window unknown</span>
          )}
        </div>
        {!summary.contextWindow ? (
          <ContextWindowBar
            categories={summary.categories}
            compactionThreshold={summary.compactionThreshold}
            contextWindow={null}
            totalTokens={summary.totalTokens}
          />
        ) : null}
      </div>

      <button
        className={s.navItem}
        data-active={navId === "overview"}
        data-testid="report-nav-overview"
        type="button"
        onClick={() => onSelectNav("overview")}
      >
        <LayersIcon aria-hidden="true" className={s.navIcon} />
        <span className={s.navLabel}>Overview</span>
      </button>

      <div className={s.partsLabel}>
        <span className={s.sideOverline}>PARTS</span>
        <span className={s.partsUnits}>Tokens</span>
      </div>

      {partEntries.map((entry) => {
        const isChild = entry.kind === "source"

        return (
          <button
            key={entry.id}
            className={isChild ? `${s.navItem} ${s.navChild}` : s.navItem}
            data-active={navId === entry.id}
            data-testid={`report-nav-${entry.id}`}
            title={entry.label}
            type="button"
            onClick={() => onSelectNav(entry.id)}
          >
            {entry.color ? (
              <span
                aria-hidden="true"
                className={s.navDot}
                style={{ backgroundColor: entry.color }}
              />
            ) : null}
            <span className={s.navLabel}>{entry.label}</span>
            <span className={s.navValue}>
              {formatCompactTokens(entry.tokens)}
            </span>
          </button>
        )
      })}

      <div className={s.sidebarSpacer} />

      {summary.contextWindow ? (
        <div className={s.freeCard}>
          <span className={s.freeCardText}>
            {summary.freeTokens !== null
              ? `${formatCompactTokens(summary.freeTokens)} free · ${Math.round((summary.freeTokens / summary.contextWindow) * 100)}% of window`
              : `Window size unknown`}
          </span>
          <ContextWindowBar
            categories={summary.categories}
            compactionThreshold={summary.compactionThreshold}
            contextWindow={summary.contextWindow}
            thresholdWidth={1}
            totalTokens={summary.totalTokens}
          />
        </div>
      ) : onOpenWindowSettings ? (
        <Button
          icon={<SlidersHorizontalIcon />}
          size="small"
          variant="secondary"
          onClick={onOpenWindowSettings}
        >
          Set context window
        </Button>
      ) : null}
    </aside>
  )
}
