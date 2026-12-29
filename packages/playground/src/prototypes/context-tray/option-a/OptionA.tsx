import { Badge, Button, IconButton, Textarea } from "@pilot43/web/components"
import {
  FilePlus2Icon,
  GlobeIcon,
  LayersIcon,
  SendIcon,
  TextCursorIcon,
  XIcon,
} from "lucide-react"
import { useMemo, useState } from "react"

import type { PrototypeComponentProps } from "../../../shared/types"
import type { ContextItem } from "../data"

import { formatTokens, itemIcons, scenarioDataFor } from "../data"
import s from "./OptionA.module.css"

export function OptionA({ stateId }: PrototypeComponentProps) {
  const initial = useMemo(() => scenarioDataFor(stateId), [stateId])
  const [items, setItems] = useState<ContextItem[]>(initial.items)
  const [popover, setPopover] = useState<"add" | "all" | null>(null)
  const [draft, setDraft] = useState(
    "Compare the two pricing pages and suggest 3 tiers",
  )

  const visibleChips = items.length > 6 ? items.slice(0, 5) : items
  const hiddenCount = items.length - visibleChips.length
  const totalTokens = items.reduce((sum, item) => sum + item.tokens, 0)

  const removeItem = (id: string) => {
    setItems((current) => current.filter((item) => item.id !== id))
  }

  const addSample = (kind: ContextItem["kind"]) => {
    const sample = initial.items[0]
    const next: ContextItem = {
      id: `added-${kind}-${Date.now()}`,
      kind,
      title:
        kind === "tab"
          ? "Active tab — example.com"
          : kind === "selection"
            ? "Новое выделение на странице"
            : "notes-from-call.md",
      subtitle: kind === "tab" ? "example.com" : "Добавлено вручную",
      tokens: 950,
      snippet: sample?.snippet ?? "Attached context snippet.",
    }
    setItems((current) => [...current, next])
    setPopover(null)
  }

  return (
    <div className={s.screen}>
      <header className={s.header}>
        <span className={s.headerTitle}>Pricing page analysis</span>
        <Badge tone="neutral">gpt-5</Badge>
      </header>

      <div className={s.messages}>
        <div className={s.assistantBubble}>
          I can compare the pages side by side. Attached tabs are sent as
          snapshots with your next message.
        </div>
        {items.length === 0 ? (
          <div className={s.emptyHint}>
            Контекст не прикреплён — модель ответит только по тексту сообщения.
            Нажмите «+ Контекст», чтобы добавить вкладку, выделение или файл.
          </div>
        ) : null}
      </div>

      <div className={s.composerArea}>
        {items.length > 0 ? (
          <div className={s.chipBar}>
            {visibleChips.map((item) => {
              const Icon = itemIcons[item.kind]
              return (
                <span key={item.id} className={s.chip} title={item.title}>
                  <Icon size={12} />
                  <span className={s.chipTitle}>{item.title}</span>
                  <button
                    aria-label={`Удалить ${item.title}`}
                    className={s.chipClose}
                    type="button"
                    onClick={() => removeItem(item.id)}
                  >
                    <XIcon size={11} />
                  </button>
                </span>
              )
            })}
            {hiddenCount > 0 ? (
              <button
                className={s.moreChip}
                type="button"
                onClick={() => setPopover(popover === "all" ? null : "all")}
              >
                +{hiddenCount} ещё
              </button>
            ) : null}
          </div>
        ) : null}

        <div className={s.meterRow}>
          <div className={s.meterTrack}>
            <div
              className={s.meterFill}
              data-high={initial.budgetPercent >= 80}
              style={{ width: `${Math.min(100, initial.budgetPercent)}%` }}
            />
          </div>
          <span className={s.meterText}>
            {formatTokens(totalTokens)} · {initial.budgetPercent}% окна
          </span>
          {initial.warning && initial.budgetPercent >= 80 ? (
            <Badge tone="warning">Сжатие истории</Badge>
          ) : null}
        </div>

        <div className={s.editorBox}>
          <Textarea
            aria-label="Сообщение"
            rows={2}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
          />
          <div className={s.editorActions}>
            <div className={s.addWrap}>
              <Button
                icon={<LayersIcon size={14} />}
                size="small"
                variant="ghost"
                onClick={() => setPopover(popover === "add" ? null : "add")}
              >
                Контекст
              </Button>
              {popover === "add" ? (
                <div className={s.popover}>
                  <button
                    className={s.popItem}
                    type="button"
                    onClick={() => addSample("tab")}
                  >
                    <GlobeIcon size={14} />
                    Текущая вкладка
                  </button>
                  <button
                    className={s.popItem}
                    type="button"
                    onClick={() => addSample("selection")}
                  >
                    <TextCursorIcon size={14} />
                    Выделенный текст
                  </button>
                  <button
                    className={s.popItem}
                    type="button"
                    onClick={() => addSample("file")}
                  >
                    <FilePlus2Icon size={14} />
                    Файл с компьютера
                  </button>
                </div>
              ) : null}
            </div>
            <IconButton
              aria-label="Отправить"
              icon={<SendIcon size={14} />}
              variant="accent"
              onClick={() => setDraft("")}
            />
          </div>
        </div>

        {popover === "all" ? (
          <div className={s.allPanel}>
            <div className={s.allHeader}>
              <span>Все источники ({items.length})</span>
              <Button
                size="small"
                variant="ghost"
                onClick={() => setPopover(null)}
              >
                Скрыть
              </Button>
            </div>
            {items.map((item) => (
              <div key={item.id} className={s.allRow}>
                <span className={s.allRowTitle}>{item.title}</span>
                <span className={s.allRowTokens}>
                  {formatTokens(item.tokens)}
                </span>
                <button
                  aria-label={`Убрать ${item.title}`}
                  className={s.chipClose}
                  type="button"
                  onClick={() => removeItem(item.id)}
                >
                  <XIcon size={12} />
                </button>
              </div>
            ))}
          </div>
        ) : null}
      </div>
    </div>
  )
}
