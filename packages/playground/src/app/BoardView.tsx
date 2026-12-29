import { Badge, Input, SegmentedControl } from "@pilot43/web/components"
import { SearchIcon } from "lucide-react"
import { useSearchParams } from "react-router"

import { scenarios } from "../shared/scenarios"
import { scenarioGroups } from "../shared/scenarios/groups"
import s from "./BoardView.module.css"
import { ScenarioCard } from "./ScenarioCard"
import { effectiveShellTheme, useShellTheme } from "./theme"

const allTags = Array.from(
  new Set(scenarios.flatMap((scenario) => scenario.tags ?? [])),
).sort()

function matchesQuery(text: string, query: string): boolean {
  return text.toLowerCase().includes(query.toLowerCase())
}

export function BoardView() {
  const [params, setParams] = useSearchParams()

  const shellTheme = useShellTheme()
  const group = params.get("group") ?? "all"
  const query = params.get("q") ?? ""
  const themeParam = params.get("theme")
  const theme =
    themeParam === "dark" || themeParam === "light"
      ? themeParam
      : effectiveShellTheme(shellTheme)
  const selectedTags = (params.get("tags") ?? "").split(",").filter(Boolean)
  const density = params.get("density") ?? "comfortable"
  const staticMode = params.get("static") === "1"

  const updateParam = (key: string, value: null | string) => {
    const next = new URLSearchParams(params)
    if (value === null || value === "") next.delete(key)
    else next.set(key, value)
    setParams(next, { replace: true })
  }

  const toggleTag = (tag: string) => {
    const next = selectedTags.includes(tag)
      ? selectedTags.filter((item) => item !== tag)
      : [...selectedTags, tag]
    updateParam("tags", next.length > 0 ? next.join(",") : null)
  }

  const filtered = scenarios.filter((scenario) => {
    if (group !== "all" && scenario.group !== group) return false
    if (
      selectedTags.length > 0 &&
      !selectedTags.every((tag) => scenario.tags?.includes(tag))
    ) {
      return false
    }
    if (!query.trim()) return true
    const haystack = [
      scenario.title,
      scenario.description ?? "",
      scenario.id,
      scenario.route ?? "",
      scenario.reportSection ?? "",
      ...(scenario.tags ?? []),
    ].join(" ")
    return matchesQuery(haystack, query)
  })

  const visibleGroups =
    group === "all"
      ? scenarioGroups
      : scenarioGroups.filter((item) => item.id === group)

  return (
    <div className={s.page}>
      <header className={s.topBar}>
        <div className={s.topRow}>
          <div className={s.heading}>
            <h1 className={s.h1}>Доска экранов</h1>
            <span className={s.subtitle}>
              Живые экраны расширения на моковом `ApiClient` — клик открывает
              фокус и состояния.
            </span>
          </div>
          <div className={s.controls}>
            <SegmentedControl
              aria-label="Плотность сетки"
              options={[
                { label: "Мелко", value: "compact" },
                { label: "Средне", value: "comfortable" },
                { label: "Крупно", value: "large" },
              ]}
              size="compact"
              value={density}
              onChange={(value) => updateParam("density", value)}
            />
            <div className={s.previewTheme}>
              <span className={s.previewThemeLabel}>Превью</span>
              <SegmentedControl
                aria-label="Тема превью"
                options={[
                  { label: "Light", value: "light" },
                  { label: "Dark", value: "dark" },
                ]}
                size="compact"
                value={theme}
                onChange={(value) => updateParam("theme", value)}
              />
            </div>
          </div>
        </div>

        <div className={s.filtersRow}>
          <div className={s.searchBox}>
            <Input
              aria-label="Поиск экранов"
              placeholder="Поиск экрана, состояния, тега…"
              value={query}
              onChange={(event) => updateParam("q", event.target.value)}
            />
            <SearchIcon className={s.searchIcon} size={14} />
          </div>
          <div className={s.groupPills}>
            <button
              className={s.pill}
              data-active={group === "all"}
              type="button"
              onClick={() => updateParam("group", null)}
            >
              Все <span className={s.pillCount}>{scenarios.length}</span>
            </button>
            {scenarioGroups.map((item) => {
              const count = scenarios.filter(
                (sc) => sc.group === item.id,
              ).length
              return (
                <button
                  key={item.id}
                  className={s.pill}
                  data-active={group === item.id}
                  type="button"
                  onClick={() => updateParam("group", item.id)}
                >
                  {item.label} <span className={s.pillCount}>{count}</span>
                </button>
              )
            })}
          </div>
        </div>

        {allTags.length > 0 ? (
          <div className={s.tagsRow}>
            <span className={s.tagsLabel}>Теги:</span>
            {allTags.map((tag) => (
              <button
                key={tag}
                className={s.tagChip}
                data-active={selectedTags.includes(tag)}
                type="button"
                onClick={() => toggleTag(tag)}
              >
                {tag}
              </button>
            ))}
            <button
              className={s.tagChip}
              data-active={staticMode}
              title="Отключает анимации и переходы во всех превью — удобно для скриншотов"
              type="button"
              onClick={() => updateParam("static", staticMode ? null : "1")}
            >
              без анимаций
            </button>
          </div>
        ) : null}
      </header>

      <div className={s.content}>
        {filtered.length === 0 ? (
          <div className={s.empty}>
            <p>Ничего не найдено по текущим фильтрам.</p>
            <Badge as="span" tone="neutral">
              Сбросьте поиск или выбранные теги
            </Badge>
          </div>
        ) : (
          visibleGroups.map((groupInfo) => {
            const items = filtered.filter((item) => item.group === groupInfo.id)
            if (items.length === 0) return null
            return (
              <section key={groupInfo.id} className={s.section}>
                <div className={s.sectionHeader}>
                  <h2 className={s.sectionTitle}>{groupInfo.label}</h2>
                  <span className={s.sectionCount}>{items.length}</span>
                </div>
                <div className={s.grid} data-density={density}>
                  {items.map((scenario) => (
                    <ScenarioCard
                      key={scenario.id}
                      previewHeight={
                        density === "compact"
                          ? 270
                          : density === "large"
                            ? 540
                            : 410
                      }
                      scenario={scenario}
                      staticMode={staticMode}
                      theme={theme}
                    />
                  ))}
                </div>
              </section>
            )
          })
        )}
      </div>
    </div>
  )
}
