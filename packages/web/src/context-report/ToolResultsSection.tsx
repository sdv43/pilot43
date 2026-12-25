import type { ContextReportToolResultsSection } from "@pilot43/protocol"

import { CheckIcon, CopyIcon, InfoIcon, TriangleAlertIcon } from "lucide-react"
import { useEffect, useRef, useState } from "react"

import { Badge } from "../app/components/Badge"
import { Button } from "../app/components/Button"
import { IconButton } from "../app/components/IconButton"
import { SegmentedControl } from "../app/components/SegmentedControl"
import { toast } from "../app/components/ToastProvider"
import { formatCompactTokens } from "../shared/context-usage"
import { formatTokenCount } from "../shared/format-tokens"
import s from "./report.module.css"
import { ReportState } from "./ReportState"
import { SectionHeader } from "./SectionHeader"
import { SectionStatus } from "./SectionStatus"
import {
  buildToolResultsReportText,
  formatArgsCompact,
  formatCharCount,
  formatJsonForDisplay,
  truncateCallId,
} from "./utils"

const DEFAULT_VISIBLE_CALLS = 7

export function ToolResultsSection({
  data,
  downloadName,
  highlightedId,
  isError,
  isLoading,
  onRetry,
  onSelect,
  onViewChange,
  selectedId,
  view,
}: {
  data: ContextReportToolResultsSection | undefined
  downloadName: string
  highlightedId?: string
  isError: boolean
  isLoading: boolean
  onRetry: () => void
  onSelect: (id: string) => void
  onViewChange: (view: "asSent" | "original") => void
  selectedId: string | undefined
  view: "asSent" | "original"
}) {
  const [showAll, setShowAll] = useState(false)
  const [isResultCopied, setIsResultCopied] = useState(false)
  const timerRef = useRef<null | ReturnType<typeof setTimeout>>(null)

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        clearTimeout(timerRef.current)
      }
    }
  }, [])

  if (!data) {
    return (
      <div className={s.sectionStack} data-testid="tool-results-section">
        <SectionHeader overline="TOOL MESSAGES" title="Tool calls & results" />
        <SectionStatus
          isError={isError}
          isLoading={isLoading}
          onRetry={onRetry}
        />
      </div>
    )
  }

  const selected =
    data.items.find((item) => item.id === selectedId) ??
    (highlightedId
      ? data.items.find((item) => item.id === highlightedId)
      : undefined) ??
    data.items[0]

  const selectedIndex = selected
    ? data.items.findIndex((item) => item.id === selected.id)
    : 0
  const limit =
    showAll || selectedIndex >= DEFAULT_VISIBLE_CALLS
      ? data.items.length
      : DEFAULT_VISIBLE_CALLS
  const shownItems = data.items.slice(0, limit)
  const hiddenItems = data.items.slice(limit)

  const displayResult = selected
    ? view === "asSent"
      ? selected.asSentResult
      : selected.originalResult
    : ""
  const resultLabel = view === "asSent" ? "RESULT AS SENT" : "ORIGINAL RESULT"

  const copyResult = () => {
    void navigator.clipboard?.writeText(displayResult).then(
      () => {
        setIsResultCopied(true)
        if (timerRef.current !== null) {
          clearTimeout(timerRef.current)
        }
        timerRef.current = setTimeout(() => {
          timerRef.current = null
          setIsResultCopied(false)
        }, 1500)
      },
      () => toast("Could not copy to clipboard", "error"),
    )
  }

  return (
    <div className={s.sectionStack} data-testid="tool-results-section">
      <SectionHeader
        copyText={buildToolResultsReportText(data)}
        description={`Call arguments ${formatCompactTokens(data.argsTokens)} · results as sent ${formatCompactTokens(data.resultsTokens)}. Older results are shortened to fit the ${formatTokenCount(data.budgetChars)}-character history budget.`}
        downloadName={downloadName}
        overline="TOOL MESSAGES"
        statusLabel={
          data.shortenedCount > 0
            ? `${data.shortenedCount} shortened`
            : undefined
        }
        title="Tool calls & results"
        tokensLabel={`~${formatCompactTokens(data.tokens)} tokens`}
      />

      {data.items.length === 0 || !selected ? (
        <div className={s.stateFill}>
          <ReportState
            description="Tool arguments and results will appear here once the assistant calls a tool."
            icon={<InfoIcon />}
            title="No tool calls yet"
          />
        </div>
      ) : (
        <div className={s.masterDetail} data-testid="master-detail">
          <div className={s.callsList}>
            <div className={s.callsListHeader}>
              <span className={s.fieldLabel}>LARGEST FIRST</span>
              <span className={s.callsCount}>{data.totalCount} calls</span>
            </div>

            <div className={s.callsScroll}>
              {shownItems.map((item) => {
                const isShortened = item.elision !== "none"

                return (
                  <button
                    key={item.id}
                    className={s.callRow}
                    data-active={selected.id === item.id}
                    data-report-item-id={item.id}
                    type="button"
                    onClick={() => onSelect(item.id)}
                  >
                    <span className={s.callRowTop}>
                      <span className={s.callRowName} title={item.name}>
                        {item.name}
                      </span>
                      <span className={s.callRowTokens}>
                        {formatCompactTokens(item.totalTokens)}
                      </span>
                    </span>
                    <span
                      className={isShortened ? s.callRowSubWarn : s.callRowSub}
                    >
                      {isShortened ? "Shortened" : item.sourceLabel}
                    </span>
                  </button>
                )
              })}
            </div>

            {hiddenItems.length > 0 ? (
              <Button
                className={s.showMoreButton}
                size="small"
                variant="ghost"
                onClick={() => setShowAll(true)}
              >
                {`Show ${hiddenItems.length} more · ${formatCompactTokens(hiddenItems.reduce((total, item) => total + item.totalTokens, 0))}`}
              </Button>
            ) : showAll && data.items.length > DEFAULT_VISIBLE_CALLS ? (
              <Button
                className={s.showMoreButton}
                size="small"
                variant="ghost"
                onClick={() => setShowAll(false)}
              >
                Show less
              </Button>
            ) : null}
          </div>

          <div className={s.callDetail} data-testid="tool-call-detail">
            <div className={s.detailHeader}>
              <h3 className={s.detailTitle} title={selected.name}>
                {selected.name}
              </h3>
              {selected.elision !== "none" ? (
                <Badge tone="warning">Shortened</Badge>
              ) : null}
              <div className={s.detailActions}>
                <SegmentedControl
                  aria-label="Tool result view"
                  options={[
                    { label: "As sent", value: "asSent" },
                    { label: "Original", value: "original" },
                  ]}
                  value={view}
                  onChange={onViewChange}
                />
              </div>
            </div>

            <p className={s.detailMeta}>
              Sent as a tool message · {truncateCallId(selected.toolCallId)}
            </p>

            <span className={s.fieldLabel}>INPUT ARGUMENTS</span>
            <div className={s.argsBox}>
              {formatArgsCompact(selected.argsText)}
            </div>

            <div className={s.resultLabelRow}>
              <span className={s.fieldLabel}>{resultLabel}</span>
              <div className={s.sectionSpacer} />
              <IconButton
                aria-label="Copy result"
                icon={isResultCopied ? <CheckIcon /> : <CopyIcon />}
                size="small"
                title="Copy result"
                variant="ghost"
                onClick={copyResult}
              />
            </div>

            {view === "asSent" && selected.elision !== "none" ? (
              <div className={s.resultBannerWarn}>
                <TriangleAlertIcon
                  aria-hidden="true"
                  className={s.bannerIconSm}
                />
                <span>
                  {selected.elision === "elided"
                    ? "Removed from history to fit the budget. The model sees only this note."
                    : "Shortened to fit the history budget. The model sees only this part."}
                </span>
              </div>
            ) : null}

            {view === "original" && selected.elision !== "none" ? (
              <div className={s.resultBannerInfo}>
                <InfoIcon aria-hidden="true" className={s.bannerIconSm} />
                <span>
                  Not sent in full. The model sees only the first{" "}
                  {formatCharCount(
                    selected.keptChars ?? selected.asSentResult.length,
                  )}{" "}
                  characters.
                </span>
              </div>
            ) : null}

            {selected.imagesCount > 0 ? (
              <div className={s.detailImagesNote}>
                {selected.imagesCount}{" "}
                {selected.imagesCount === 1 ? "image" : "images"}{" "}
                {selected.imagesDropped
                  ? "dropped with shortened text."
                  : "counted in Images."}
              </div>
            ) : null}

            <div className={s.resultBox}>
              <pre className={s.codePreSm}>
                {formatJsonForDisplay(displayResult)}
              </pre>
            </div>

            <div className={s.detailFooterMeta}>
              <span className={s.detailFooterMain}>
                {view === "asSent"
                  ? `~${formatCompactTokens(selected.asSentTokens)} tokens as sent`
                  : `~${formatCompactTokens(selected.originalTokens)} tokens in the original`}
              </span>
              <span className={s.detailFooterSide}>
                {view === "asSent"
                  ? `Original: ~${formatCompactTokens(selected.originalTokens)} tokens`
                  : `Sent: ~${formatCompactTokens(selected.asSentTokens)} tokens`}
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
