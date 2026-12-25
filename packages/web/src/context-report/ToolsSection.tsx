import type { ContextReportToolsSection } from "@pilot43/protocol"

import {
  CheckIcon,
  ChevronDownIcon,
  ChevronRightIcon,
  CopyIcon,
} from "lucide-react"
import { useEffect, useRef, useState } from "react"

import { Badge } from "../app/components/Badge"
import { Button } from "../app/components/Button"
import { IconButton } from "../app/components/IconButton"
import { toast } from "../app/components/ToastProvider"
import { cn } from "../shared/cn"
import { formatCompactTokens } from "../shared/context-usage"
import s from "./report.module.css"
import { ReportState } from "./ReportState"
import { sumTokens } from "./section-helpers"
import { SectionHeader } from "./SectionHeader"
import { SectionStatus } from "./SectionStatus"
import { buildToolsReportText } from "./utils"

const DEFAULT_VISIBLE_TOOLS = 2

export function ToolsSection({
  data,
  downloadName,
  highlightedId,
  isError,
  isLoading,
  onRetry,
}: {
  data: ContextReportToolsSection | undefined
  downloadName: string
  highlightedId?: string
  isError: boolean
  isLoading: boolean
  onRetry: () => void
}) {
  const [collapsedGroups, setCollapsedGroups] = useState<
    Record<string, boolean>
  >({})
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>(
    {},
  )
  const [openTools, setOpenTools] = useState<Record<string, boolean>>({})
  const [copiedTool, setCopiedTool] = useState<null | string>(null)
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
      <div className={s.sectionStack} data-testid="tools-section">
        <SectionHeader overline="TOOLS PARAMETER" title="Tools & schemas" />
        <SectionStatus
          isError={isError}
          isLoading={isLoading}
          onRetry={onRetry}
        />
      </div>
    )
  }

  const defaultOpenName =
    data.groups[0]?.tools[1]?.name ?? data.groups[0]?.tools[0]?.name

  const copyToolSchema = (toolName: string, schemaJson: string) => {
    void navigator.clipboard?.writeText(schemaJson).then(
      () => {
        setCopiedTool(toolName)
        if (timerRef.current !== null) {
          clearTimeout(timerRef.current)
        }
        timerRef.current = setTimeout(() => {
          timerRef.current = null
          setCopiedTool(null)
        }, 1500)
      },
      () => toast("Could not copy to clipboard", "error"),
    )
  }

  return (
    <div className={s.sectionStack} data-testid="tools-section">
      <SectionHeader
        copyText={buildToolsReportText(data)}
        description={`${data.toolCount} enabled tools. Every request carries the name, description and input schema of each one.`}
        downloadName={downloadName}
        overline="TOOLS PARAMETER"
        title="Tools & schemas"
        tokensLabel={`~${formatCompactTokens(data.tokens)} tokens`}
      />

      {data.toolCount === 0 ? (
        <div className={s.stateFill}>
          <ReportState
            description="No tools are enabled for this chat. Enable tools in the side panel to see their schemas here."
            icon={<ChevronDownIcon />}
            title="No tools enabled"
          />
        </div>
      ) : (
        data.groups.map((group) => {
          const isCollapsed =
            (collapsedGroups[group.id] ?? false) &&
            !group.tools.some((tool) => tool.name === highlightedId)
          const highlightIndex = group.tools.findIndex(
            (tool) => tool.name === highlightedId,
          )
          const limit = expandedGroups[group.id]
            ? group.tools.length
            : Math.max(DEFAULT_VISIBLE_TOOLS, highlightIndex + 1)
          const shownTools = group.tools.slice(0, limit)
          const hiddenTools = group.tools.slice(limit)

          return (
            <section key={group.id} className={s.toolGroup}>
              <button
                aria-expanded={!isCollapsed}
                className={s.groupHeaderButton}
                type="button"
                onClick={() =>
                  setCollapsedGroups((prev) => ({
                    ...prev,
                    [group.id]: !(prev[group.id] ?? false),
                  }))
                }
              >
                {isCollapsed ? (
                  <ChevronRightIcon
                    aria-hidden="true"
                    className={s.groupChevron}
                  />
                ) : (
                  <ChevronDownIcon
                    aria-hidden="true"
                    className={s.groupChevron}
                  />
                )}
                <span className={s.groupTitle}>{group.title}</span>
                <Badge tone="neutral">{`${group.tools.length} ${group.tools.length === 1 ? "tool" : "tools"}`}</Badge>
                <div className={s.sectionSpacer} />
                <span className={s.groupTokens}>
                  {formatCompactTokens(group.tokens)} tokens
                </span>
              </button>

              {!isCollapsed ? (
                <div className={s.toolList}>
                  {shownTools.map((tool) => {
                    const isOpen =
                      openTools[tool.name] ??
                      (tool.name === defaultOpenName ||
                        tool.name === highlightedId)

                    return (
                      <div
                        key={tool.name}
                        className={s.toolItem}
                        data-report-item-id={tool.name}
                      >
                        {isOpen ? (
                          <div className={s.expandedIndent}>
                            <div
                              className={cn(
                                s.expandedBox,
                                highlightedId === tool.name &&
                                  s.highlightOutline,
                              )}
                            >
                              <div className={s.expandedHeader}>
                                <button
                                  aria-expanded="true"
                                  className={s.expandedHeaderToggle}
                                  type="button"
                                  onClick={() =>
                                    setOpenTools((prev) => ({
                                      ...prev,
                                      [tool.name]: false,
                                    }))
                                  }
                                >
                                  <ChevronDownIcon
                                    aria-hidden="true"
                                    className={s.groupChevron}
                                  />
                                  <span className={s.expandedToolName}>
                                    {tool.name}
                                  </span>
                                  <span className={s.expandedMeta}>
                                    {tool.sourceLabel} · ~
                                    {formatCompactTokens(tool.tokens)} tokens
                                  </span>
                                </button>
                                <IconButton
                                  aria-label={`Copy ${tool.name} schema`}
                                  icon={
                                    copiedTool === tool.name ? (
                                      <CheckIcon />
                                    ) : (
                                      <CopyIcon />
                                    )
                                  }
                                  size="small"
                                  title="Copy input schema"
                                  variant="ghost"
                                  onClick={() =>
                                    copyToolSchema(tool.name, tool.schemaJson)
                                  }
                                />
                              </div>
                              <p className={s.expandedDesc}>
                                {tool.description}
                              </p>
                              <pre className={s.schemaBox}>
                                {tool.schemaJson}
                              </pre>
                            </div>
                          </div>
                        ) : (
                          <button
                            aria-expanded={false}
                            className={s.toolRow}
                            type="button"
                            onClick={() =>
                              setOpenTools((prev) => ({
                                ...prev,
                                [tool.name]: true,
                              }))
                            }
                          >
                            <ChevronRightIcon
                              aria-hidden="true"
                              className={s.groupChevron}
                            />
                            <span className={s.toolName}>{tool.name}</span>
                            <span className={s.toolShortDesc}>
                              {tool.shortDescription}
                            </span>
                            <span className={s.toolTokens}>
                              ~{formatCompactTokens(tool.tokens)} tokens
                            </span>
                          </button>
                        )}
                      </div>
                    )
                  })}

                  {hiddenTools.length > 0 ? (
                    <div className={s.moreRow}>
                      <Button
                        size="small"
                        variant="ghost"
                        onClick={() =>
                          setExpandedGroups((prev) => ({
                            ...prev,
                            [group.id]: true,
                          }))
                        }
                      >
                        {`Show ${hiddenTools.length} more · ${formatCompactTokens(sumTokens(hiddenTools))}`}
                      </Button>
                    </div>
                  ) : expandedGroups[group.id] &&
                    group.tools.length > DEFAULT_VISIBLE_TOOLS ? (
                    <div className={s.moreRow}>
                      <Button
                        size="small"
                        variant="ghost"
                        onClick={() =>
                          setExpandedGroups((prev) => ({
                            ...prev,
                            [group.id]: false,
                          }))
                        }
                      >
                        Show less
                      </Button>
                    </div>
                  ) : null}
                </div>
              ) : null}
            </section>
          )
        })
      )}
    </div>
  )
}
