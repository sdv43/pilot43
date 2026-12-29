import { Badge, IconButton, Select, Toggle } from "@pilot43/web/components"
import {
  ChevronDownIcon,
  ChevronUpIcon,
  PlusIcon,
  SendIcon,
  Trash2Icon,
} from "lucide-react"
import { useMemo, useState } from "react"

import type { PrototypeComponentProps } from "../../../shared/types"
import type { ContextItem, ItemKind } from "../data"

import { formatTokens, itemIcons, kindLabels, scenarioDataFor } from "../data"
import s from "./OptionB.module.css"

interface RowItem extends ContextItem {
  enabled: boolean
}

const groupOrder: ItemKind[] = ["tab", "selection", "file", "note"]

export function OptionB({ stateId }: PrototypeComponentProps) {
  const initial = useMemo(() => scenarioDataFor(stateId), [stateId])
  const [expanded, setExpanded] = useState(true)
  const [rows, setRows] = useState<RowItem[]>(() =>
    initial.items.map((item) => ({ ...item, enabled: true })),
  )

  const activeTokens = rows
    .filter((row) => row.enabled)
    .reduce((sum, row) => sum + row.tokens, 0)
  const activeCount = rows.filter((row) => row.enabled).length
  const share = Math.min(
    99,
    Math.round(
      initial.budgetPercent *
        (activeTokens /
          (initial.items.reduce((sum, item) => sum + item.tokens, 0) || 1)) +
        11,
    ),
  )

  return (
    <div className={s.screen}>
      <header className={s.header}>
        <span className={s.headerTitle}>Pricing page analysis</span>
        <Badge tone="neutral">gpt-5</Badge>
      </header>

      <div className={s.messages}>
        <div className={s.userBubble}>
          Find pricing complaints on these pages
        </div>
        <div className={s.assistantBubble}>
          Toggle sources below to see how the token estimate changes before you
          send.
        </div>
      </div>

      <div className={s.footer}>
        <div className={s.tray}>
          <button
            aria-expanded={expanded}
            className={s.trayHeader}
            type="button"
            onClick={() => setExpanded((value) => !value)}
          >
            <span className={s.trayTitle}>Контекст сообщения</span>
            <Badge tone={activeCount > 0 ? "accent" : "neutral"}>
              {activeCount} из {rows.length}
            </Badge>
            <span className={s.trayTokens}>
              {formatTokens(activeTokens)} ток.
            </span>
            {expanded ? (
              <ChevronDownIcon size={14} />
            ) : (
              <ChevronUpIcon size={14} />
            )}
          </button>

          {expanded ? (
            <div className={s.trayBody}>
              {rows.length === 0 ? (
                <div className={s.emptyBox}>
                  <p className={s.emptyText}>Источники пока не добавлены.</p>
                  <button
                    className={s.addBtn}
                    type="button"
                    onClick={() => {
                      const sample = scenarioDataFor("populated").items[0]
                      setRows([{ ...sample, enabled: true }])
                    }}
                  >
                    <PlusIcon size={13} /> Добавить текущую вкладку
                  </button>
                </div>
              ) : (
                <div className={s.groups}>
                  {groupOrder.map((kind) => {
                    const groupRows = rows.filter((row) => row.kind === kind)
                    if (groupRows.length === 0) return null
                    return (
                      <div key={kind} className={s.group}>
                        <div className={s.groupLabel}>{kindLabels[kind]}</div>
                        {groupRows.map((row) => {
                          const Icon = itemIcons[row.kind]
                          return (
                            <div
                              key={row.id}
                              className={s.itemRow}
                              data-disabled={!row.enabled}
                            >
                              <Icon className={s.itemIcon} size={14} />
                              <div className={s.itemMeta}>
                                <span className={s.itemTitle} title={row.title}>
                                  {row.title}
                                </span>
                                <span className={s.itemSub}>
                                  {row.subtitle}
                                </span>
                              </div>
                              <span className={s.itemTokens}>
                                {formatTokens(row.tokens)}
                              </span>
                              <Toggle
                                aria-label={`Включить ${row.title}`}
                                checked={row.enabled}
                                onChange={() =>
                                  setRows((current) =>
                                    current.map((item) =>
                                      item.id === row.id
                                        ? { ...item, enabled: !item.enabled }
                                        : item,
                                    ),
                                  )
                                }
                              />
                              <IconButton
                                aria-label={`Удалить ${row.title}`}
                                icon={<Trash2Icon size={12} />}
                                size="small"
                                variant="ghost"
                                onClick={() =>
                                  setRows((current) =>
                                    current.filter(
                                      (item) => item.id !== row.id,
                                    ),
                                  )
                                }
                              />
                            </div>
                          )
                        })}
                      </div>
                    )
                  })}
                  <button
                    className={s.inlineAdd}
                    type="button"
                    onClick={() => {
                      const sample =
                        scenarioDataFor("overflow").items[rows.length % 4]
                      if (sample) {
                        setRows((current) => [
                          ...current,
                          { ...sample, id: `row-${Date.now()}`, enabled: true },
                        ])
                      }
                    }}
                  >
                    <PlusIcon size={12} /> Добавить источник
                  </button>
                </div>
              )}

              <div className={s.budgetBlock}>
                <div className={s.budgetLabels}>
                  <span>Окно контекста</span>
                  <span data-high={share >= 80}>{share}%</span>
                </div>
                <div className={s.budgetTrack}>
                  <div
                    className={s.budgetFill}
                    data-high={share >= 80}
                    style={{ width: `${share}%` }}
                  />
                </div>
                {share >= 80 && (initial.warning || rows.length > 0) ? (
                  <p className={s.warningText}>
                    Высокая заполненность: при превышении лимита старые
                    сообщения будут суммаризированы.
                  </p>
                ) : null}
              </div>
            </div>
          ) : null}
        </div>

        <div className={s.composer}>
          <div className={s.placeholderInput}>Спросить что-нибудь…</div>
          <div className={s.composerBar}>
            <Select
              aria-label="Модель"
              options={[{ label: "gpt-5 · medium", value: "gpt-5" }]}
              variant="chip"
            />
            <IconButton
              aria-label="Отправить"
              icon={<SendIcon size={14} />}
              variant="accent"
            />
          </div>
        </div>
      </div>
    </div>
  )
}
