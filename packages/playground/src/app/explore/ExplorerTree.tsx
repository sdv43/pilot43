import type { KeyboardEvent } from "react"

import { ChevronDownIcon, ChevronRightIcon } from "lucide-react"
import { useRef, useState } from "react"

import type { VisibleRow } from "./treeModel"

import s from "./ExplorerTree.module.css"

interface ExplorerTreeProps {
  rows: VisibleRow[]
  selectedId: string
  onSelect: (scenarioId: string) => void
  onToggle: (row: VisibleRow) => void
}

export function ExplorerTree({
  onSelect,
  onToggle,
  rows,
  selectedId,
}: ExplorerTreeProps) {
  const itemsRef = useRef(new Map<string, HTMLDivElement>())
  const [focusedKey, setFocusedKey] = useState<null | string>(null)
  const activeKey =
    focusedKey && rows.some((row) => row.key === focusedKey)
      ? focusedKey
      : (rows.find((row) => row.scenarioId === selectedId)?.key ?? rows[0]?.key)

  const focusKey = (key: null | string | undefined) => {
    if (!key) return
    itemsRef.current.get(key)?.focus()
  }

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const targetEl = event.target as HTMLElement | null
    const currentKey =
      targetEl?.closest("[data-row-key]")?.getAttribute("data-row-key") ??
      activeKey
    const index = Math.max(
      0,
      rows.findIndex((row) => row.key === currentKey),
    )
    const current = rows[index]
    if (!current) return

    if (event.key === "ArrowDown") {
      event.preventDefault()
      focusKey(rows[Math.min(rows.length - 1, index + 1)]?.key)
    } else if (event.key === "ArrowUp") {
      event.preventDefault()
      focusKey(rows[Math.max(0, index - 1)]?.key)
    } else if (event.key === "ArrowRight") {
      event.preventDefault()
      if (current.expandable && !current.expanded) onToggle(current)
      else if (current.expanded) focusKey(rows[index + 1]?.key)
    } else if (event.key === "ArrowLeft") {
      event.preventDefault()
      if (current.expandable && current.expanded) onToggle(current)
      else focusKey(current.parentKey ?? undefined)
    } else if (event.key === "Enter" || event.key === " ") {
      event.preventDefault()
      if (current.type === "group") onToggle(current)
      else if (current.scenarioId) onSelect(current.scenarioId)
    }
  }

  return (
    <div
      aria-label="Дерево экранов и состояний"
      className={s.tree}
      role="tree"
      onKeyDown={handleKeyDown}
    >
      {rows.map((row) => {
        const isSelected =
          row.type === "scenario" && row.scenarioId === selectedId
        const leftPadding = 8 + row.depth * 15

        return (
          <div
            data-row-key={row.key}
            key={row.key}
            ref={(node) => {
              if (node) itemsRef.current.set(row.key, node)
              else itemsRef.current.delete(row.key)
            }}
            aria-expanded={row.expandable ? row.expanded : undefined}
            aria-level={row.depth + 1}
            aria-selected={row.type === "group" ? undefined : isSelected}
            className={s.row}
            data-active={isSelected}
            data-match={row.matched}
            role="treeitem"
            style={{ paddingLeft: leftPadding }}
            tabIndex={row.key === activeKey ? 0 : -1}
            onClick={() => {
              if (row.type === "group") onToggle(row)
              else if (row.scenarioId) onSelect(row.scenarioId)
            }}
            onFocus={() => setFocusedKey(row.key)}
          >
            {row.expandable ? (
              <span
                aria-hidden="true"
                className={s.chevron}
                onClick={(event) => {
                  event.stopPropagation()
                  onToggle(row)
                }}
              >
                {row.expanded ? (
                  <ChevronDownIcon size={14} />
                ) : (
                  <ChevronRightIcon size={14} />
                )}
              </span>
            ) : (
              <span aria-hidden="true" className={s.chevronSpacer} />
            )}

            {row.type === "group" ? (
              <span className={s.folderLabel}>{row.label}</span>
            ) : (
              <>
                {row.scenario && !row.scenario.parent ? (
                  <span className={s.rootDot} />
                ) : (
                  <span className={s.dot} data-tone={row.badgeTone} />
                )}
                <span className={s.rowTitle} title={row.label}>
                  {row.label}
                </span>
              </>
            )}

            {row.count > 0 ? (
              <span className={s.count}>{row.count}</span>
            ) : null}
          </div>
        )
      })}
      {rows.length === 0 ? (
        <div className={s.empty}>
          Ничего не найдено. Сбросьте поиск или фильтр.
        </div>
      ) : null}
    </div>
  )
}
