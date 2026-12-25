import type { ContextReportAttachmentsSection } from "@pilot43/protocol"

import { CheckIcon, CopyIcon, PaperclipIcon } from "lucide-react"
import { useEffect, useRef, useState } from "react"

import { Badge } from "../app/components/Badge"
import { Button } from "../app/components/Button"
import { IconButton } from "../app/components/IconButton"
import { toast } from "../app/components/ToastProvider"
import { formatCompactTokens } from "../shared/context-usage"
import s from "./report.module.css"
import { ReportState } from "./ReportState"
import { sumTokens } from "./section-helpers"
import { SectionHeader } from "./SectionHeader"
import { SectionStatus } from "./SectionStatus"
import { buildAttachmentsReportText, formatByteSize } from "./utils"

const DEFAULT_VISIBLE_ATTACHMENTS = 4

export function AttachmentsSection({
  data,
  downloadName,
  highlightedId,
  isError,
  isLoading,
  onRetry,
  onSelect,
  scope,
  selectedId,
}: {
  data: ContextReportAttachmentsSection | undefined
  downloadName: string
  highlightedId?: string
  isError: boolean
  isLoading: boolean
  onRetry: () => void
  onSelect: (id: string) => void
  scope: "draft" | "sent"
  selectedId: string | undefined
}) {
  const [showAll, setShowAll] = useState(false)
  const [isCopied, setIsCopied] = useState(false)
  const timerRef = useRef<null | ReturnType<typeof setTimeout>>(null)

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        clearTimeout(timerRef.current)
      }
    }
  }, [])

  const headerProps =
    scope === "draft"
      ? {
          description:
            "From the composer, not sent yet. Files from earlier messages are in Attachments in chat.",
          overline: "NEXT USER MESSAGE",
          title: "Draft & attachments",
        }
      : {
          description:
            "Already sent and repeated in every request. New files are in Draft & attachments until you send them.",
          overline: "SENT USER MESSAGES",
          title: "Attachments in chat",
        }

  if (!data) {
    return (
      <div className={s.sectionStack} data-testid="attachments-section">
        <SectionHeader
          overline={headerProps.overline}
          title={headerProps.title}
        />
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
    showAll || selectedIndex >= DEFAULT_VISIBLE_ATTACHMENTS
      ? data.items.length
      : DEFAULT_VISIBLE_ATTACHMENTS
  const shownItems = data.items.slice(0, limit)
  const hiddenItems = data.items.slice(limit)

  const copyPreview = () => {
    if (!selected) {
      return
    }
    void navigator.clipboard?.writeText(selected.xmlText).then(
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
    <div className={s.sectionStack} data-testid="attachments-section">
      <SectionHeader
        copyText={
          data.items.length > 0 ? buildAttachmentsReportText(data) : undefined
        }
        description={headerProps.description}
        downloadName={data.items.length > 0 ? downloadName : undefined}
        overline={headerProps.overline}
        title={headerProps.title}
        tokensLabel={`~${formatCompactTokens(data.tokens)} tokens`}
      />

      {data.items.length === 0 || !selected ? (
        <div className={s.stateFill}>
          <ReportState
            description={
              scope === "draft" && !data.hasDraft
                ? "Open this report from the context indicator in the side panel to include the text and files currently in your composer."
                : scope === "draft"
                  ? "Your composer has no text or files yet. Type a message or attach a tab or file in the side panel."
                  : "No files, tabs or selections have been sent in this chat yet."
            }
            icon={<PaperclipIcon />}
            title={
              scope === "draft" && !data.hasDraft
                ? "Draft is not shared right now"
                : "No attachments"
            }
          />
        </div>
      ) : (
        <>
          <div className={s.attachmentsTable} data-testid="attachments-table">
            <div className={s.attachmentsHead}>
              <span className={s.fieldLabel}>TYPE</span>
              <span className={s.fieldLabel}>ITEM</span>
              <span className={`${s.fieldLabel} ${s.alignRight}`}>SIZE</span>
              <span className={`${s.fieldLabel} ${s.alignRight}`}>TOKENS</span>
            </div>

            {shownItems.map((item) => (
              <button
                key={item.id}
                className={s.attachmentRow}
                data-active={selected.id === item.id}
                data-report-item-id={item.id}
                type="button"
                onClick={() => onSelect(item.id)}
              >
                <span className={s.attachmentType}>{item.typeLabel}</span>
                <span className={s.attachmentNames}>
                  <span className={s.attachmentTitle} title={item.title}>
                    {item.title}
                  </span>
                  <span className={s.attachmentSub} title={item.subtitle}>
                    {item.subtitle}
                  </span>
                </span>
                <span className={s.attachmentSize}>
                  {formatByteSize(item.sizeBytes)}
                </span>
                <span className={s.attachmentTokens}>
                  {item.typeLabel === "Image"
                    ? "—"
                    : formatCompactTokens(item.tokens)}
                </span>
              </button>
            ))}

            {hiddenItems.length > 0 ? (
              <div className={s.attachmentMoreRow}>
                <Button
                  size="small"
                  variant="ghost"
                  onClick={() => setShowAll(true)}
                >
                  {`Show ${hiddenItems.length} more · ${formatCompactTokens(sumTokens(hiddenItems))}`}
                </Button>
              </div>
            ) : showAll && data.items.length > DEFAULT_VISIBLE_ATTACHMENTS ? (
              <div className={s.attachmentMoreRow}>
                <Button
                  size="small"
                  variant="ghost"
                  onClick={() => setShowAll(false)}
                >
                  Show less
                </Button>
              </div>
            ) : null}
          </div>

          <section
            className={s.previewPanel}
            data-testid="attachment-preview-panel"
          >
            <div className={s.previewHeader}>
              <span className={s.fieldLabel}>PREVIEW</span>
              <span className={s.previewSubtitle}>
                {selected.title} · {selected.contextLabel}
              </span>
              <div className={s.sectionSpacer} />
              <Badge tone="neutral">XML</Badge>
              <IconButton
                aria-label="Copy preview XML"
                icon={isCopied ? <CheckIcon /> : <CopyIcon />}
                size="small"
                title="Copy XML"
                variant="ghost"
                onClick={copyPreview}
              />
            </div>

            <div className={s.previewXmlBox}>
              <pre className={s.codePreSm}>{selected.xmlText}</pre>
            </div>
          </section>
        </>
      )}
    </div>
  )
}
