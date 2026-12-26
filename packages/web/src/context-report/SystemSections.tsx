import type {
  ContextReportSystemSection,
  ContextReportSystemSource,
} from "@pilot43/protocol"

import { CheckIcon, CopyIcon, InfoIcon } from "lucide-react"
import { useEffect, useRef, useState } from "react"

import { Badge } from "../app/components/Badge"
import { Button } from "../app/components/Button"
import { SegmentedControl } from "../app/components/SegmentedControl"
import { toast } from "../app/components/ToastProvider"
import { formatCompactTokens } from "../shared/context-usage"
import s from "./report.module.css"
import { ReportState } from "./ReportState"
import { SectionHeader } from "./SectionHeader"
import { SectionStatus } from "./SectionStatus"
import {
  describeSystemSources,
  formatCharCount,
  getWorkspaceSettingsUrl,
} from "./utils"

export function SystemPromptSection({
  data,
  downloadName,
  isError,
  isLoading,
  mode,
  onModeChange,
  onRetry,
  onSelectSource,
}: {
  data: ContextReportSystemSection | undefined
  downloadName: string
  isError: boolean
  isLoading: boolean
  mode: "by-source" | "raw"
  onModeChange: (mode: "by-source" | "raw") => void
  onRetry: () => void
  onSelectSource: (sourceId: string) => void
}) {
  const viewSwitch = (
    <SegmentedControl
      aria-label="System prompt view"
      options={[
        { label: "Raw text", value: "raw" },
        { label: "By source", value: "by-source" },
      ]}
      value={mode}
      onChange={onModeChange}
    />
  )

  if (!data) {
    return (
      <div className={s.sectionStack} data-testid="system-section">
        <SectionHeader
          overline="FIRST MESSAGE · SYSTEM ROLE"
          switchControl={viewSwitch}
          title="System prompt"
        />
        <SectionStatus
          isError={isError}
          isLoading={isLoading}
          onRetry={onRetry}
        />
      </div>
    )
  }

  const description =
    mode === "raw"
      ? `Sent as the first message of every request. Combined from ${describeSystemSources(data.sources)}.`
      : "Grouped by source, without wrapper tags. Raw text shows the exact string that is sent."

  return (
    <div className={s.sectionStack} data-testid="system-section">
      <SectionHeader
        copyText={data.text}
        description={description}
        downloadName={downloadName}
        downloadText={data.text}
        overline="FIRST MESSAGE · SYSTEM ROLE"
        switchControl={viewSwitch}
        title="System prompt"
        tokensLabel={`~${formatCompactTokens(data.tokens)} tokens`}
      />

      {mode === "raw" ? (
        <>
          <div className={s.sourceTextBoxRaw}>
            <pre className={s.codePre}>{data.text}</pre>
          </div>
          <div className={s.sourceFooterRow}>
            <span>{formatCharCount(data.chars)} characters · plain text</span>
          </div>
        </>
      ) : (
        <div className={s.sourceCardList}>
          {data.sources.map((source) => (
            <SourceSummaryCard
              key={source.id}
              source={source}
              onSelectSource={onSelectSource}
            />
          ))}
        </div>
      )}
    </div>
  )
}

function SourceSummaryCard({
  onSelectSource,
  source,
}: {
  onSelectSource: (sourceId: string) => void
  source: ContextReportSystemSource
}) {
  const [isCopied, setIsCopied] = useState(false)
  const timerRef = useRef<null | ReturnType<typeof setTimeout>>(null)

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        clearTimeout(timerRef.current)
      }
    }
  }, [])

  const copyInner = () => {
    void navigator.clipboard?.writeText(source.innerText).then(
      () => {
        setIsCopied(true)
        if (timerRef.current !== null) {
          clearTimeout(timerRef.current)
        }
        timerRef.current = setTimeout(() => {
          timerRef.current = null
          setIsCopied(false)
        }, 1500)
      },
      () => toast("Could not copy to clipboard", "error"),
    )
  }

  return (
    <section className={s.sourceCard} data-testid={`source-card-${source.id}`}>
      <div className={s.sourceCardHeader}>
        <span aria-hidden="true" className={s.systemDot} />
        <button
          className={s.sourceCardTitle}
          title={`Open ${source.title}`}
          type="button"
          onClick={() => onSelectSource(source.id)}
        >
          {source.title}
        </button>
        <span className={s.sourceCardTag} title={source.tag}>
          {source.tag}
        </span>
        <div className={s.sourceCardRight}>
          <span className={s.sourceTokens}>
            ~{formatCompactTokens(source.tokens)} tokens
          </span>
          <span className={s.sourcePercent}>
            {Math.round(source.percentOfSystem)}% of prompt
          </span>
          <Button
            icon={isCopied ? <CheckIcon /> : <CopyIcon />}
            size="small"
            variant="ghost"
            onClick={copyInner}
          >
            {isCopied ? "Copied" : "Copy"}
          </Button>
        </div>
      </div>
      <p className={s.sourceSnippet}>{source.innerText}</p>
    </section>
  )
}

export function SystemSourceSection({
  data,
  downloadName,
  isError,
  isLoading,
  mode,
  onModeChange,
  onRetry,
  onSelectNavSystem,
  sourceId,
  workspaceId,
}: {
  data: ContextReportSystemSection | undefined
  downloadName: string
  isError: boolean
  isLoading: boolean
  mode: "inner" | "raw"
  onModeChange: (mode: "inner" | "raw") => void
  onRetry: () => void
  onSelectNavSystem: () => void
  sourceId: string
  workspaceId: null | string | undefined
}) {
  const viewSwitch = (
    <SegmentedControl
      aria-label="Source text view"
      options={[
        { label: "Inner text", value: "inner" },
        { label: "With XML tags", value: "raw" },
      ]}
      value={mode}
      onChange={onModeChange}
    />
  )

  if (!data) {
    return (
      <div className={s.sectionStack} data-testid="system-source-section">
        <SectionHeader
          overline="SYSTEM PROMPT · SOURCE"
          switchControl={viewSwitch}
          title="Source"
        />
        <SectionStatus
          isError={isError}
          isLoading={isLoading}
          onRetry={onRetry}
        />
      </div>
    )
  }

  const source = data.sources.find((item) => item.id === sourceId)
  if (!source) {
    return (
      <div className={s.sectionStack} data-testid="system-source-section">
        <div className={s.stateFill}>
          <ReportState
            actions={[
              { label: "Back to system prompt", onClick: onSelectNavSystem },
            ]}
            description="This source is no longer part of the system prompt. It may belong to an MCP server that is now disconnected."
            icon={<InfoIcon />}
            title="Source not in system prompt"
          />
        </div>
      </div>
    )
  }

  const displayedText = mode === "inner" ? source.innerText : source.rawText
  const percentInt = Math.round(source.percentOfSystem)
  const innerSubLabel =
    source.kind === "tool"
      ? "as returned by the server, without the wrapper tag"
      : source.kind === "workspace"
        ? "from workspace settings, without the wrapper tag"
        : source.kind === "skills"
          ? "skill names and descriptions enabled in this workspace, without the wrapper tag"
          : "built into the extension, without a wrapper tag"
  const bannerText =
    mode === "inner"
      ? source.note
      : source.kind === "base"
        ? "Base instructions are added without an XML wrapper tag."
        : "The tags tell the model where the text comes from. They are added by Pilot43, not by the server."

  const openWorkspaceSettings = () => {
    if (!workspaceId) {
      return
    }
    window.open(
      getWorkspaceSettingsUrl(window.location.href, workspaceId),
      "_blank",
      "noopener",
    )
  }

  return (
    <div className={s.sectionStack} data-testid="system-source-section">
      <SectionHeader
        copyText={displayedText}
        downloadName={downloadName}
        downloadText={displayedText}
        extraActions={
          source.kind === "workspace" && workspaceId ? (
            <Button
              size="small"
              variant="secondary"
              onClick={openWorkspaceSettings}
            >
              Edit workspace
            </Button>
          ) : undefined
        }
        overline="SYSTEM PROMPT · SOURCE"
        switchControl={viewSwitch}
        title={source.title}
        titleExtra={
          source.kind === "base" ? (
            <Badge tone="neutral">Built-in</Badge>
          ) : undefined
        }
        tokensLabel={`~${formatCompactTokens(source.tokens)} tokens`}
      />

      <div className={s.metaCard} data-testid="source-meta-card">
        <div className={s.metaFact}>
          <span className={s.fieldLabel}>SOURCE TYPE</span>
          <span className={s.metaValue} title={source.sourceTypeLabel}>
            {source.sourceTypeLabel}
          </span>
        </div>
        <div className={s.metaFact}>
          <span className={s.fieldLabel}>SERVER / KEY</span>
          <span className={s.metaValue} title={source.serverKey}>
            {source.serverKey}
          </span>
        </div>
        <div className={s.metaFact}>
          <span className={s.fieldLabel}>EDITABLE IN PILOT43</span>
          <span className={s.metaValue} title={source.editableLabel}>
            {source.editableLabel}
          </span>
        </div>
      </div>

      <div className={s.infoBanner} data-testid="source-info-banner">
        <InfoIcon aria-hidden="true" className={s.bannerIcon} />
        <span className={s.bannerText}>{bannerText}</span>
      </div>

      <div className={s.contentLabelRow} data-testid="source-content-label">
        <span className={s.fieldLabel}>
          {mode === "inner" ? "INNER TEXT" : "TEXT WITH TAGS"}
        </span>
        <span className={s.contentSubLabel}>
          {mode === "inner"
            ? innerSubLabel
            : "exactly as it appears in the system prompt"}
        </span>
      </div>

      <div className={s.sourceTextBox} data-testid="source-text-box">
        <pre className={s.codePre}>{displayedText}</pre>
      </div>

      <div className={s.sourceFooterRow}>
        <span>
          {formatCharCount(displayedText.length)} characters
          {mode === "raw" && source.kind !== "base" ? " with tags" : ""} ·{" "}
          {percentInt}% of the system prompt
        </span>
      </div>
    </div>
  )
}
