import type { ContextReportMessagesSection } from "@pilot43/protocol"

import { MessageSquareIcon } from "lucide-react"
import { useState } from "react"

import { Badge } from "../app/components/Badge"
import { Button } from "../app/components/Button"
import { SegmentedControl } from "../app/components/SegmentedControl"
import { cn } from "../shared/cn"
import { formatCompactTokens } from "../shared/context-usage"
import s from "./report.module.css"
import { ReportState } from "./ReportState"
import { sumTokens } from "./section-helpers"
import { SectionHeader } from "./SectionHeader"
import { SectionStatus } from "./SectionStatus"
import {
  buildMessagesReportText,
  type MessageFilter,
  stripUserRequestWrapper,
} from "./utils"

const DEFAULT_VISIBLE_MESSAGES = 4

export function MessagesSection({
  data,
  downloadName,
  filter,
  highlightedId,
  isError,
  isLoading,
  onFilterChange,
  onRetry,
}: {
  data: ContextReportMessagesSection | undefined
  downloadName: string
  filter: MessageFilter
  highlightedId?: string
  isError: boolean
  isLoading: boolean
  onFilterChange: (filter: MessageFilter) => void
  onRetry: () => void
}) {
  const [showAll, setShowAll] = useState(false)

  if (!data) {
    return (
      <div className={s.sectionStack} data-testid="messages-section">
        <SectionHeader
          overline="USER & ASSISTANT MESSAGES"
          title="Messages & summary"
        />
        <SectionStatus
          isError={isError}
          isLoading={isLoading}
          onRetry={onRetry}
        />
      </div>
    )
  }

  const filtered = data.items.filter(
    (item) => filter === "all" || item.bucket === filter,
  )
  const highlightIndex = filtered.findIndex((item) => item.id === highlightedId)
  const limit = showAll
    ? filtered.length
    : Math.max(DEFAULT_VISIBLE_MESSAGES, highlightIndex + 1)
  const shownItems = filtered.slice(0, limit)
  const hiddenItems = filtered.slice(limit)

  return (
    <div className={s.sectionStack} data-testid="messages-section">
      <SectionHeader
        copyText={buildMessagesReportText(data, filter)}
        description="Conversation text as sent, oldest first. Attachments and images are counted in their own sections."
        downloadName={downloadName}
        downloadText={buildMessagesReportText(data, filter)}
        overline="USER & ASSISTANT MESSAGES"
        title="Messages & summary"
        tokensLabel={`~${formatCompactTokens(data.tokens)} tokens`}
      />

      <div className={s.filterSelfStart} data-testid="role-filter">
        <SegmentedControl
          aria-label="Message role filter"
          options={[
            {
              label: `All · ${formatCompactTokens(data.tokens)}`,
              value: "all",
            },
            {
              label: `Summary · ${formatCompactTokens(data.summaryTokens)}`,
              value: "summary",
            },
            {
              label: `User · ${formatCompactTokens(data.userTokens)}`,
              value: "user",
            },
            {
              label: `Assistant · ${formatCompactTokens(data.assistantTokens)}`,
              value: "assistant",
            },
          ]}
          value={filter}
          onChange={(value) => {
            setShowAll(false)
            onFilterChange(value)
          }}
        />
      </div>

      {filtered.length === 0 ? (
        <div className={s.stateFill}>
          <ReportState
            description={
              data.items.length === 0
                ? "Conversation text will appear here after you send a message."
                : "No messages of this role are in the current context."
            }
            icon={<MessageSquareIcon />}
            title="No messages"
          />
        </div>
      ) : (
        <div className={s.messageList}>
          {shownItems.map((item) => {
            const bodyText =
              item.bucket === "user"
                ? stripUserRequestWrapper(item.contentText)
                : item.contentText || item.reasoningText || ""

            return (
              <article
                key={item.id}
                className={cn(
                  s.messageCard,
                  highlightedId === item.id && s.highlightOutline,
                )}
                data-report-item-id={item.id}
              >
                <div className={s.messageHeader}>
                  <Badge
                    tone={item.bucket === "summary" ? "accent" : "neutral"}
                  >
                    {item.bucket === "summary"
                      ? "Summary"
                      : item.bucket === "assistant"
                        ? "Assistant"
                        : "User"}
                  </Badge>
                  <span className={s.messageMeta}>
                    {item.kind === "summary"
                      ? `${item.runLabel} · sent inside the first user message`
                      : item.kind === "context"
                        ? `${item.runLabel} · environment & todo list`
                        : item.runLabel}
                  </span>
                  <div className={s.sectionSpacer} />
                  <span className={s.messageTokens}>
                    {formatCompactTokens(item.tokens)}
                  </span>
                </div>

                {bodyText ? <p className={s.messageBody}>{bodyText}</p> : null}

                {item.footerNote ? (
                  <p className={s.messageNote}>{item.footerNote}</p>
                ) : null}
              </article>
            )
          })}

          {hiddenItems.length > 0 ? (
            <div className={s.messageMoreRow}>
              <Button
                size="small"
                variant="ghost"
                onClick={() => setShowAll(true)}
              >
                {`Show ${hiddenItems.length} more messages · ${formatCompactTokens(sumTokens(hiddenItems))}`}
              </Button>
            </div>
          ) : showAll && filtered.length > DEFAULT_VISIBLE_MESSAGES ? (
            <div className={s.messageMoreRow}>
              <Button
                size="small"
                variant="ghost"
                onClick={() => setShowAll(false)}
              >
                Show fewer messages
              </Button>
            </div>
          ) : null}
        </div>
      )}
    </div>
  )
}
