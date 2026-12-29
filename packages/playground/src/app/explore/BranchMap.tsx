import { Maximize2Icon, PlusIcon } from "lucide-react"
import { Link } from "react-router"

import type { ScenarioDefinition, ThemeMode } from "../../shared/types"

import { groupBySubgroup, scenarioBadge } from "../../shared/tree"
import { FitFrame } from "../FitFrame"
import { buildScenarioFrameUrl } from "../frameUrl"
import s from "./BranchMap.module.css"

interface BranchMapProps {
  root: ScenarioDefinition
  items: ScenarioDefinition[]
  selectedId: string
  theme: ThemeMode
  onSelect: (id: string) => void
  onAddState: (subgroup?: string) => void
  promptCopied: boolean
}

export function BranchMap({
  items,
  onAddState,
  onSelect,
  promptCopied,
  root,
  selectedId,
  theme,
}: BranchMapProps) {
  const groups = groupBySubgroup(items)

  return (
    <section aria-label="Схема ветки" className={s.panel}>
      <header className={s.panelHeader}>
        <div className={s.headerTitle}>
          <span>Схема ветки</span>
          <span className={s.headerHint}>родитель сверху · состояния ниже</span>
        </div>
        <span className={s.headerCount}>{items.length} состояний</span>
      </header>

      <div className={s.mapBody}>
        <div className={s.anchor}>
          <span className={s.anchorDot} />
          <span className={s.anchorTitle}>{root.title}</span>
          <span className={s.anchorTag}>базовый</span>
          <span className={s.anchorRoute}>
            {root.kind === "report"
              ? root.reportSection
              : `#${root.route ?? "/"}`}
          </span>
        </div>

        {groups.length === 0 ? (
          <div className={s.emptyMap}>
            <p>У этого основного экрана пока нет дочерних состояний.</p>
            <button
              className={s.addBtn}
              type="button"
              onClick={() => onAddState()}
            >
              <PlusIcon size={14} />
              {promptCopied
                ? "Промпт скопирован!"
                : "+ Добавить первое состояние"}
            </button>
          </div>
        ) : (
          <div className={s.sections}>
            {groups.map((group) => (
              <div key={group.label} className={s.section}>
                <div className={s.sectionCard}>
                  <div className={s.sectionHeader}>
                    <span className={s.sectionTitle}>{group.label}</span>
                    <span className={s.sectionCount}>{group.items.length}</span>
                  </div>

                  <div className={s.grid}>
                    {group.items.map((item) => {
                      const badge = scenarioBadge(item)
                      const isSelected = item.id === selectedId
                      return (
                        <div
                          key={item.id}
                          className={s.item}
                          data-selected={isSelected}
                          data-testid={`branch-item-${item.id}`}
                        >
                          <div className={s.itemThumb}>
                            <FitFrame
                              boxHeight={98}
                              frameHeight={item.height ?? 720}
                              frameWidth={item.width ?? 400}
                              src={buildScenarioFrameUrl(item.id, { theme })}
                              theme={theme}
                              title={item.title}
                            />
                          </div>
                          <div className={s.itemRight}>
                            <button
                              className={s.selectBtn}
                              title={`${item.title} — показать слева`}
                              type="button"
                              onClick={() => onSelect(item.id)}
                            >
                              {item.title}
                            </button>
                            <div className={s.itemFooter}>
                              <span className={s.badge} data-tone={badge.tone}>
                                {badge.label}
                              </span>
                              <Link
                                aria-label={`Открыть ${item.title} в фокусе`}
                                className={s.openLink}
                                title="Открыть в фокусе 1:1"
                                to={`/focus/${item.id}`}
                              >
                                <Maximize2Icon size={12} />
                              </Link>
                            </div>
                          </div>
                        </div>
                      )
                    })}

                    <button
                      className={s.inlineAdd}
                      title={`Копировать промпт для нового состояния в подгруппу «${group.label}»`}
                      type="button"
                      onClick={() => onAddState(group.label)}
                    >
                      <PlusIcon size={13} />
                      {promptCopied ? "Промпт скопирован" : "Новое состояние"}
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  )
}
