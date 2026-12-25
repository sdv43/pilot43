import type {
  ContextReportNavId,
  ContextReportSummary,
} from "@pilot43/protocol"

import { ChevronDownIcon, LayersIcon } from "lucide-react"
import { useEffect, useRef, useState } from "react"

import { formatCompactTokens } from "../shared/context-usage"
import { formatTokenCount } from "../shared/format-tokens"
import s from "./report.module.css"
import { getPartNavEntries } from "./utils"

export function NarrowSectionPicker({
  navId,
  onSelectNav,
  summary,
}: {
  navId: ContextReportNavId
  onSelectNav: (navId: ContextReportNavId) => void
  summary: ContextReportSummary
}) {
  const [isOpen, setIsOpen] = useState(false)
  const wrapRef = useRef<HTMLDivElement | null>(null)
  const partEntries = getPartNavEntries(summary)
  const currentEntry = partEntries.find((entry) => entry.id === navId)
  const currentLabel =
    navId === "overview" ? "Overview" : (currentEntry?.label ?? "Section")

  useEffect(() => {
    if (!isOpen) {
      return
    }

    const handlePointerDown = (event: MouseEvent) => {
      if (
        wrapRef.current &&
        event.target instanceof Node &&
        !wrapRef.current.contains(event.target)
      ) {
        setIsOpen(false)
      }
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setIsOpen(false)
      }
    }

    document.addEventListener("mousedown", handlePointerDown)
    document.addEventListener("keydown", handleKeyDown)
    return () => {
      document.removeEventListener("mousedown", handlePointerDown)
      document.removeEventListener("keydown", handleKeyDown)
    }
  }, [isOpen])

  const choose = (next: ContextReportNavId) => {
    setIsOpen(false)
    onSelectNav(next)
  }

  return (
    <div className={s.narrowPicker} data-testid="section-picker">
      <div ref={wrapRef} className={s.pickerSelectWrap}>
        <button
          aria-expanded={isOpen}
          aria-haspopup="menu"
          aria-label="Section picker"
          className={s.pickerSelect}
          data-testid="section-picker-select"
          type="button"
          onClick={() => setIsOpen((prev) => !prev)}
        >
          {navId === "overview" ? (
            <LayersIcon aria-hidden="true" className={s.pickerIcon} />
          ) : currentEntry?.color ? (
            <span
              aria-hidden="true"
              className={s.navDot}
              style={{ backgroundColor: currentEntry.color }}
            />
          ) : null}
          <span className={s.pickerLabel}>{currentLabel}</span>
          {currentEntry ? (
            <span className={s.pickerTokens}>
              {formatCompactTokens(currentEntry.tokens)}
            </span>
          ) : null}
          <ChevronDownIcon aria-hidden="true" className={s.pickerChevron} />
        </button>

        {isOpen ? (
          <div
            aria-label="Report sections"
            className={s.pickerMenu}
            data-testid="section-picker-menu"
            role="menu"
          >
            <button
              className={s.navItem}
              data-active={navId === "overview"}
              role="menuitem"
              type="button"
              onClick={() => choose("overview")}
            >
              <LayersIcon aria-hidden="true" className={s.navIcon} />
              <span className={s.navLabel}>Overview</span>
            </button>
            {partEntries.map((entry) => (
              <button
                key={entry.id}
                className={
                  entry.kind === "source"
                    ? `${s.navItem} ${s.navChild}`
                    : s.navItem
                }
                data-active={navId === entry.id}
                role="menuitem"
                type="button"
                onClick={() => choose(entry.id)}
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
            ))}
          </div>
        ) : null}
      </div>

      <span className={s.pickerSummary}>
        {summary.contextWindow
          ? `${formatCompactTokens(summary.totalTokens)} / ${formatTokenCount(summary.contextWindow)} · ${summary.percentOfWindow ?? 0}% of window`
          : `~${formatCompactTokens(summary.totalTokens)} tokens · Window unknown`}
      </span>
    </div>
  )
}
