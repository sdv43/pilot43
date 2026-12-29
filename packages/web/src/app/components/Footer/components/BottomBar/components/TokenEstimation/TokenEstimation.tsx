import type {
  ContextReportModelRef,
  ContextReportQuery,
} from "@pilot43/protocol"

import { parseModelProviderModelId } from "@pilot43/protocol"
import {
  ExternalLinkIcon,
  LoaderCircleIcon,
  TriangleAlertIcon,
  XIcon,
} from "lucide-react"
import { useId, useMemo, useRef, useState } from "react"

import { useChatTokenEstimateGet } from "../../../../../../../queries/chat"
import { useChatContextBreakdownGet } from "../../../../../../../queries/contextReport"
import { useModelProviderModelsGet } from "../../../../../../../queries/modelProvider"
import { cn } from "../../../../../../../shared/cn"
import { buildContextReportUrl } from "../../../../../../../shared/context-report"
import { useContextReportDraftPublisher } from "../../../../../../../shared/context-report-bridge"
import {
  formatCompactTokens,
  getWindowUsageInfo,
} from "../../../../../../../shared/context-usage"
import { ContextWindowBar } from "../../../../../../../shared/ContextWindowBar"
import {
  useCurrentChatId,
  useCurrentWorkspaceId,
} from "../../../../../../../shared/useCurrentWorkspace"
import { useDebouncedValue } from "../../../../../../../shared/useDebouncedValue"
import { Button } from "../../../../../Button"
import { IconButton } from "../../../../../IconButton"
import { Loader } from "../../../../../Loader"
import { Popover } from "../../../../../Popover"
import { useFooterStore } from "../../../../store"
import {
  buildMessagePayload,
  estimateDraftMessageTokenCount,
  getModelProviderModel,
} from "../../utils"
import s from "./TokenEstimation.module.css"
import {
  formatEstimate,
  formatWindowUsedLabel,
  getContextUsage,
  getPopoverNotice,
  getUsedLabelTone,
  type UsedLabelTone,
} from "./utils"

const EMPTY_REPORT_QUERY: ContextReportQuery = {
  chatId: null,
  model: { name: "", providerId: "" },
}

/**
 * Size of the next request; with a known context window it shows
 * "12.4k / 200k" and a ring that turns amber from 80%. Clicking it opens the
 * context breakdown popover (Variant C).
 */
export function TokenEstimation({ className }: { className?: string }) {
  const currentChatId = useCurrentChatId()
  const currentWorkspaceId = useCurrentWorkspaceId()
  const [panelId] = useState(() =>
    typeof crypto.randomUUID === "function"
      ? crypto.randomUUID()
      : `panel-${Date.now()}-${Math.random().toString(36).slice(2)}`,
  )
  const { data } = useChatTokenEstimateGet(currentChatId)
  const editorValue = useFooterStore((state) => state.editorValue)
  const attachments = useFooterStore((state) => state.attachments)
  const toolsState = useFooterStore((state) => state.toolsState)
  const selectedModelId = useFooterStore((state) => state.selectedModelId)
  const { data: groups } = useModelProviderModelsGet()
  const contextWindow = getModelProviderModel(groups, selectedModelId)?.model
    .contextWindow

  const selected = getModelProviderModel(groups, selectedModelId)
  const { modelName: parsedModelName, providerId: parsedProviderId } =
    parseModelProviderModelId(selectedModelId)
  const modelRef = useMemo<ContextReportModelRef | null>(() => {
    const name = selected?.model.name ?? parsedModelName
    const providerId = selected?.model.providerId ?? parsedProviderId
    if (!name || !providerId) {
      return null
    }

    return {
      name,
      providerId,
      ...(contextWindow ? { contextWindow } : {}),
    }
  }, [
    contextWindow,
    parsedModelName,
    parsedProviderId,
    selected?.model.name,
    selected?.model.providerId,
  ])

  useContextReportDraftPublisher({
    chatId: currentChatId,
    model: modelRef,
    panelId,
    ...(currentWorkspaceId ? { workspaceId: currentWorkspaceId } : {}),
  })

  const id = useId().replace(/:/g, "")
  const popoverId = `context-breakdown-${id}`
  const anchorName = `--context-breakdown-${id}`
  const popoverRef = useRef<HTMLDivElement | null>(null)
  const [isOpen, setIsOpen] = useState(false)

  const draftPayload = useMemo(
    () => buildMessagePayload(editorValue, attachments),
    [attachments, editorValue],
  )
  const debouncedDraft = useDebouncedValue(draftPayload, 300)

  const reportQuery = useMemo<ContextReportQuery | null>(() => {
    if (!modelRef) {
      return null
    }

    return {
      chatId: currentChatId,
      draft: debouncedDraft,
      model: modelRef,
      toolsState,
      ...(currentWorkspaceId ? { workspaceId: currentWorkspaceId } : {}),
    }
  }, [currentChatId, currentWorkspaceId, debouncedDraft, modelRef, toolsState])

  const fallbackQuery: ContextReportQuery = reportQuery ?? EMPTY_REPORT_QUERY
  const {
    data: summary,
    isError,
    refetch,
  } = useChatContextBreakdownGet(fallbackQuery, {
    enabled: isOpen && !!reportQuery,
  })

  const storedEstimate = data ?? 0
  const draftEstimate = estimateDraftMessageTokenCount(editorValue, attachments)
  const estimate = storedEstimate + draftEstimate
  const usage = getContextUsage(estimate, contextWindow)

  const openReport = (navId: "overview" = "overview") => {
    if (!modelRef) {
      return
    }

    popoverRef.current?.hidePopover()

    const url = buildContextReportUrl(window.location.href, {
      chatId: currentChatId,
      model: modelRef,
      navId,
      panelId,
      ...(currentWorkspaceId ? { workspaceId: currentWorkspaceId } : {}),
    })
    window.open(url, "_blank", "noopener")
  }

  const openModelWindowSettings = () => {
    const providerId = modelRef?.providerId
    if (!providerId) {
      return
    }

    popoverRef.current?.hidePopover()
    const url = new URL(
      `sidepanel.html#/settings/providers/${encodeURIComponent(providerId)}`,
      window.location.href,
    )
    window.open(url.toString(), "_blank", "noopener")
  }

  if (estimate <= 0) {
    return (
      <span
        className={cn(s.tokenEstimate, className)}
        data-testid="token-estimation"
      />
    )
  }

  const totalTokens = summary?.totalTokens ?? estimate
  const totalWindow = summary ? summary.contextWindow : (contextWindow ?? null)
  const compactionThreshold = summary?.compactionThreshold ?? 0.8
  const windowInfo = getWindowUsageInfo(
    totalTokens,
    totalWindow,
    compactionThreshold,
  )
  const percentOfWindow = windowInfo.percentOfWindow
  const usedTone = getUsedLabelTone(
    totalTokens,
    totalWindow,
    compactionThreshold,
  )
  const notice = summary ? getPopoverNotice(summary) : null
  const popoverState = !summary
    ? "loading"
    : summary.isSummarising
      ? "summarising"
      : windowInfo.isOverWindow
        ? "over"
        : windowInfo.isWindowKnown
          ? windowInfo.isHigh
            ? "high"
            : "normal"
          : "unknown"

  return (
    <>
      <button
        aria-expanded={isOpen}
        aria-haspopup="dialog"
        aria-label="Context usage"
        className={cn(s.tokenEstimate, s.trigger, className)}
        data-level={usage?.isHigh ? "high" : "normal"}
        data-testid="token-estimation"
        popoverTarget={popoverId}
        style={{ anchorName }}
        title={
          usage?.isHigh
            ? "The context is almost full. Click for context breakdown."
            : "Approximate size of the next request. Click to see what makes it up."
        }
        type="button"
      >
        {usage ? (
          <svg aria-hidden="true" className={s.ring} viewBox="0 0 12 12">
            <circle className={s.track} cx="6" cy="6" r="4.5" />
            <circle
              className={s.used}
              cx="6"
              cy="6"
              pathLength="100"
              r="4.5"
              strokeDasharray={`${usage.percent} 100`}
            />
          </svg>
        ) : null}
        {usage
          ? `${formatEstimate(estimate, false)} / ${formatEstimate(contextWindow ?? 0, false)}`
          : `${formatEstimate(estimate, true)} tokens`}
      </button>

      <Popover
        ref={popoverRef}
        anchorName={anchorName}
        aria-label="Context breakdown"
        className={s.popover}
        data-state={popoverState}
        data-testid="context-breakdown-popover"
        id={popoverId}
        role="dialog"
        onOpenChange={setIsOpen}
      >
        <div className={s.body}>
          <div className={s.header}>
            <h2 className={s.title}>Context</h2>
            <div className={s.headerActions}>
              <IconButton
                aria-label="Open context report"
                data-testid="context-breakdown-open-report"
                disabled={!modelRef}
                icon={<ExternalLinkIcon />}
                size="small"
                title="Open full context report in a new tab"
                variant="ghost"
                onClick={() => openReport()}
              />
              <IconButton
                aria-label="Close context breakdown"
                icon={<XIcon />}
                size="small"
                title="Close"
                variant="ghost"
                onClick={() => popoverRef.current?.hidePopover()}
              />
            </div>
          </div>

          <div className={s.totalRow}>
            <div className={s.totalLeft}>
              <span className={s.totalValue}>
                {windowInfo.isWindowKnown
                  ? formatCompactTokens(totalTokens)
                  : `~${formatCompactTokens(totalTokens)}`}
              </span>
              <span className={s.totalWindow}>
                {windowInfo.contextWindow
                  ? `/ ${formatEstimate(windowInfo.contextWindow, false)} window`
                  : "tokens"}
              </span>
            </div>
            <span className={cn(s.usedLabel, usedToneClass(usedTone))}>
              {formatWindowUsedLabel(percentOfWindow)}
            </span>
          </div>

          {summary ? (
            <>
              <ContextWindowBar
                categories={summary.categories}
                compactionThreshold={summary.compactionThreshold}
                contextWindow={summary.contextWindow}
                testId="context-breakdown-bar"
                totalTokens={summary.totalTokens}
              />

              {notice?.kind === "hint" ? (
                <p className={s.hint}>{notice.text}</p>
              ) : notice ? (
                <div
                  className={cn(s.notice, noticeClass(notice.kind))}
                  data-kind={notice.kind}
                  role="status"
                >
                  {notice.kind === "info" ? (
                    <LoaderCircleIcon
                      aria-hidden="true"
                      className={cn(s.noticeIcon, s.spinner)}
                    />
                  ) : (
                    <TriangleAlertIcon
                      aria-hidden="true"
                      className={s.noticeIcon}
                    />
                  )}
                  <span className={s.noticeText}>{notice.text}</span>
                </div>
              ) : null}

              <div className={s.rows}>
                {summary.categories.map((category) => (
                  <div
                    key={category.id}
                    className={s.row}
                    data-testid={`context-breakdown-row-${category.id}`}
                    title={`${category.label}: ~${category.tokens.toLocaleString("en-US")} tokens`}
                  >
                    <span
                      aria-hidden="true"
                      className={s.dot}
                      style={{ backgroundColor: category.color }}
                    />
                    <span className={s.rowLabel}>{category.label}</span>
                    <span className={s.rowTokens}>
                      {formatCompactTokens(category.tokens)}
                    </span>
                  </div>
                ))}
              </div>

              {!windowInfo.isWindowKnown ? (
                <Button
                  className={s.setWindowButton}
                  data-testid="context-breakdown-set-window"
                  disabled={!modelRef?.providerId}
                  size="small"
                  variant="secondary"
                  onClick={openModelWindowSettings}
                >
                  Set context window
                </Button>
              ) : null}
            </>
          ) : (
            <div className={s.status} role="status">
              {isError ? (
                <>
                  <span>Could not estimate the context breakdown.</span>
                  <Button
                    size="small"
                    variant="secondary"
                    onClick={() => void refetch()}
                  >
                    Retry
                  </Button>
                </>
              ) : (
                <>
                  <Loader className={s.loader} />
                  <span>Estimating context…</span>
                </>
              )}
            </div>
          )}
        </div>
      </Popover>
    </>
  )
}

function usedToneClass(tone: UsedLabelTone): string | undefined {
  switch (tone) {
    case "muted":
      return s.usedMuted
    case "warning":
      return s.usedWarning
    case "over":
      return s.usedOver
    case "normal":
      return undefined
  }
}

function noticeClass(kind: "danger" | "info" | "warning"): string {
  switch (kind) {
    case "info":
      return s.noticeInfo
    case "warning":
      return s.noticeWarning
    case "danger":
      return s.noticeDanger
  }
}
