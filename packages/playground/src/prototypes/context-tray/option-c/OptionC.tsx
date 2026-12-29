import {
  Badge,
  Button,
  Checkbox,
  Dialog,
  IconButton,
  Input,
  SegmentedControl,
} from "@pilot43/web/components"
import {
  LayersIcon,
  PaperclipIcon,
  PlusIcon,
  SendIcon,
  Trash2Icon,
} from "lucide-react"
import { useMemo, useState } from "react"

import type { PrototypeComponentProps } from "../../../shared/types"
import type { ContextItem } from "../data"

import { formatTokens, itemIcons, scenarioDataFor } from "../data"
import s from "./OptionC.module.css"

interface ItemRow extends ContextItem {
  selected: boolean
}

export function OptionC({ stateId }: PrototypeComponentProps) {
  const initial = useMemo(() => scenarioDataFor(stateId), [stateId])
  const [rows, setRows] = useState<ItemRow[]>(() =>
    initial.items.map((item) => ({ ...item, selected: true })),
  )
  const [dialogOpen, setDialogOpen] = useState(false)
  const [filter, setFilter] = useState<"all" | "other" | "tab">("all")
  const [search, setSearch] = useState("")
  const [activeId, setActiveId] = useState<null | string>(
    initial.items[0]?.id ?? null,
  )

  const selectedRows = rows.filter((row) => row.selected)
  const totalTokens = selectedRows.reduce((sum, row) => sum + row.tokens, 0)

  const filtered = rows.filter((row) => {
    if (filter === "tab" && row.kind !== "tab") return false
    if (filter === "other" && row.kind === "tab") return false
    if (search.trim())
      return row.title.toLowerCase().includes(search.toLowerCase())
    return true
  })

  const activeItem = rows.find((row) => row.id === activeId) ?? filtered[0]

  return (
    <div className={s.screen}>
      <header className={s.header}>
        <span className={s.headerTitle}>Pricing page analysis</span>
        <Badge tone="neutral">gpt-5</Badge>
      </header>

      <div className={s.messages}>
        <div className={s.userBubble}>
          Compare the two pricing pages and suggest 3 tiers
        </div>
        <div className={s.assistantBubble}>
          <p className={s.p}>
            Based on the attached snapshots, both pages anchor on per-seat
            pricing.
          </p>
          <p className={s.p}>
            Open «Контекст» in the composer to inspect or exclude any source
            before the next turn.
          </p>
        </div>
      </div>

      <div className={s.footer}>
        <div className={s.composer}>
          <div className={s.placeholderInput}>Сообщение…</div>
          <div className={s.composerRow}>
            <div className={s.pillGroup}>
              <button
                className={s.contextPill}
                type="button"
                onClick={() => setDialogOpen(true)}
              >
                <LayersIcon size={13} />
                <span>Контекст</span>
                <span className={s.pillDivider}>·</span>
                <span>{selectedRows.length}</span>
                <span className={s.pillTokens}>
                  {formatTokens(totalTokens)}
                </span>
              </button>
              <IconButton
                aria-label="Быстрое вложение"
                icon={<PaperclipIcon size={14} />}
                size="small"
                variant="ghost"
                onClick={() => setDialogOpen(true)}
              />
            </div>
            <IconButton
              aria-label="Отправить"
              icon={<SendIcon size={14} />}
              variant="accent"
            />
          </div>
        </div>
        {initial.budgetPercent >= 80 ? (
          <div className={s.footerWarning}>
            <Badge tone="warning">
              Окно заполнено на {initial.budgetPercent}%
            </Badge>
            <span className={s.warningHint}>
              Отключите крупные вкладки в Контексте
            </span>
          </div>
        ) : null}
      </div>

      <DialogShell
        activeItem={activeItem}
        filter={filter}
        filtered={filtered}
        open={dialogOpen}
        rowsCount={rows.length}
        search={search}
        selectedCount={selectedRows.length}
        onAddRow={() => {
          const next: ItemRow = {
            id: `new-${Date.now()}`,
            kind: "tab",
            selected: true,
            snippet: "Fresh snapshot of the active browser tab.",
            subtitle: "example.com/new",
            title: `Новая вкладка (${rows.length + 1})`,
            tokens: 1800,
          }
          setRows((current) => [...current, next])
          setActiveId(next.id)
        }}
        onClose={() => setDialogOpen(false)}
        onDeleteRow={(id) =>
          setRows((current) => current.filter((row) => row.id !== id))
        }
        onFilterChange={setFilter}
        onReset={() =>
          setRows(initial.items.map((item) => ({ ...item, selected: true })))
        }
        onSearchChange={setSearch}
        onSelectRow={(id) => setActiveId(id)}
        onToggleRow={(id) =>
          setRows((current) =>
            current.map((row) =>
              row.id === id ? { ...row, selected: !row.selected } : row,
            ),
          )
        }
      />
    </div>
  )
}

interface DialogShellProps {
  open: boolean
  activeItem: ItemRow | undefined
  filtered: ItemRow[]
  filter: "all" | "other" | "tab"
  rowsCount: number
  search: string
  selectedCount: number
  onClose: () => void
  onFilterChange: (value: "all" | "other" | "tab") => void
  onReset: () => void
  onSearchChange: (value: string) => void
  onSelectRow: (id: string) => void
  onToggleRow: (id: string) => void
  onAddRow: () => void
  onDeleteRow: (id: string) => void
}

function DialogShell({
  activeItem,
  filtered,
  filter,
  onAddRow,
  onClose,
  onDeleteRow,
  onFilterChange,
  onReset,
  onSearchChange,
  onSelectRow,
  onToggleRow,
  open,
  rowsCount,
  search,
  selectedCount,
}: DialogShellProps) {
  return (
    <Dialog
      footer={
        <div className={s.dialogFooter}>
          <Button size="small" variant="ghost" onClick={onReset}>
            Сбросить
          </Button>
          <Button size="small" onClick={onClose}>
            Готово · {selectedCount}
          </Button>
        </div>
      }
      open={open}
      title={`Контекст сообщения (${rowsCount})`}
      onOpenChange={(next) => {
        if (!next) onClose()
      }}
    >
      <div className={s.dialogBody}>
        <Input
          aria-label="Поиск источника"
          placeholder="Найти вкладку, файл, заметку…"
          value={search}
          variant="search"
          onChange={(event) => onSearchChange(event.target.value)}
        />
        <div className={s.filterRow}>
          <SegmentedControl
            aria-label="Тип источников"
            options={[
              { label: "Все", value: "all" },
              { label: "Вкладки", value: "tab" },
              { label: "Прочее", value: "other" },
            ]}
            size="compact"
            value={filter}
            onChange={onFilterChange}
          />
          <Button
            icon={<PlusIcon size={12} />}
            size="small"
            variant="ghost"
            onClick={onAddRow}
          >
            Добавить
          </Button>
        </div>

        <div className={s.sourceList}>
          {filtered.length === 0 ? (
            <p className={s.emptyText}>Источники не найдены.</p>
          ) : (
            filtered.map((row) => {
              const Icon = itemIcons[row.kind]
              const isActive = activeItem?.id === row.id
              return (
                <div
                  key={row.id}
                  className={s.sourceRow}
                  data-active={isActive}
                >
                  <Checkbox
                    aria-label={`Выбрать ${row.title}`}
                    checked={row.selected}
                    onChange={() => onToggleRow(row.id)}
                  />
                  <button
                    className={s.sourceMain}
                    type="button"
                    onClick={() => onSelectRow(row.id)}
                  >
                    <Icon size={13} />
                    <span className={s.sourceTitle}>{row.title}</span>
                  </button>
                  <span className={s.sourceTokens}>
                    {formatTokens(row.tokens)}
                  </span>
                  <button
                    aria-label={`Удалить ${row.title}`}
                    className={s.removeBtn}
                    type="button"
                    onClick={() => onDeleteRow(row.id)}
                  >
                    <Trash2Icon size={12} />
                  </button>
                </div>
              )
            })
          )}
        </div>

        {activeItem ? (
          <div className={s.previewBox}>
            <div className={s.previewHeader}>
              <span>{activeItem.title}</span>
              <span className={s.sourceTokens}>{activeItem.subtitle}</span>
            </div>
            <pre className={s.previewText}>{activeItem.snippet}</pre>
          </div>
        ) : (
          <div className={s.previewBox}>
            <p className={s.emptyText}>
              Нет источников — сообщение уйдёт без дополнительного контекста.
            </p>
          </div>
        )}
      </div>
    </Dialog>
  )
}
