import { Input, SegmentedControl, Select } from "@pilot43/web/components"
import {
  CheckIcon,
  ChevronsDownUpIcon,
  ChevronsUpDownIcon,
  Maximize2Icon,
  PlusIcon,
  SearchIcon,
} from "lucide-react"
import { useEffect, useMemo, useRef, useState } from "react"
import { Link, useSearchParams } from "react-router"

import type { TreeFilter } from "../../shared/tree"
import type { ThemeMode } from "../../shared/types"
import type { VisibleRow } from "./treeModel"

import { prototypes } from "../../shared/prototype-registry"
import { scenarios } from "../../shared/scenarios"
import { groupLabel } from "../../shared/scenarios/groups"
import {
  buildScenarioForest,
  getAncestorIds,
  getDescendantIds,
  getRootScenario,
  matchesScenarioQuery,
} from "../../shared/tree"
import { FitFrame } from "../FitFrame"
import { buildScenarioFrameUrl } from "../frameUrl"
import { effectiveShellTheme, setShellTheme, useShellTheme } from "../theme"
import { useViewportHeight } from "../useViewportHeight"
import { BranchMap } from "./BranchMap"
import { CanvasBranch } from "./CanvasBranch"
import { ExplorerTree } from "./ExplorerTree"
import s from "./ExplorerView.module.css"
import { addStatePrompt } from "./prompts"
import {
  ancestorExpandKeys,
  buildVisibleRows,
  defaultExpandedKeys,
} from "./treeModel"

const filterOptions: { label: string; value: TreeFilter }[] = [
  { label: "Все", value: "all" },
  { label: "Меню / диалоги", value: "dialogs" },
  { label: "Ошибки", value: "errors" },
]

export function ExplorerView() {
  const [params, setParams] = useSearchParams()
  const shellTheme = useShellTheme()
  const viewportHeight = useViewportHeight()

  const forest = useMemo(() => buildScenarioForest(scenarios), [])
  const rootScenarios = useMemo(
    () => forest.map((node) => node.scenario),
    [forest],
  )

  const view = params.get("view") === "canvas" ? "canvas" : "tree"
  const branchParam = params.get("branch")
  const nodeParam = params.get("node")

  const fallbackBranch = rootScenarios[0] ?? scenarios[0]
  const baseBranch =
    (branchParam ? scenarios.find((s) => s.id === branchParam) : undefined) ??
    fallbackBranch

  const selectedScenario =
    (nodeParam ? scenarios.find((s) => s.id === nodeParam) : undefined) ??
    baseBranch

  const rootScenario = getRootScenario(scenarios, selectedScenario.id)

  const themeParam = params.get("theme")
  const theme: ThemeMode =
    themeParam === "dark" || themeParam === "light"
      ? themeParam
      : effectiveShellTheme(shellTheme)

  const q = params.get("q") ?? ""
  const filterParam = params.get("filter")
  const filter: TreeFilter =
    filterParam === "errors" || filterParam === "dialogs" ? filterParam : "all"

  const inspectParam = params.get("inspect")
  const inspectScenario =
    view === "canvas" && inspectParam
      ? (scenarios.find((s) => s.id === inspectParam) ?? null)
      : null

  const [expandedKeys, setExpandedKeys] = useState<string[]>(() =>
    Array.from(
      new Set([
        ...defaultExpandedKeys(forest),
        ...ancestorExpandKeys(scenarios, selectedScenario.id),
      ]),
    ),
  )
  const [copiedPrompt, setCopiedPrompt] = useState(false)
  const [previewStatus, setPreviewStatus] = useState<{
    forId: string
    ready: boolean
    error: null | string
  }>({ error: null, forId: selectedScenario.id, ready: false })
  const [findQuery, setFindQuery] = useState("")

  const searchRef = useRef<HTMLInputElement>(null)
  const iframeRef = useRef<HTMLIFrameElement>(null)
  const mainScrollRef = useRef<HTMLDivElement>(null)
  const treeScrollRef = useRef<HTMLDivElement>(null)

  const expandedSet = useMemo(() => new Set(expandedKeys), [expandedKeys])

  const visibleRows = useMemo(
    () =>
      buildVisibleRows({
        allScenarios: scenarios,
        expandedIds: expandedSet,
        filter,
        nodes: forest,
        query: q,
      }),
    [expandedSet, filter, forest, q],
  )

  const branchDescendants = useMemo(() => {
    const ids = new Set(getDescendantIds(scenarios, rootScenario.id))
    return scenarios.filter((s) => ids.has(s.id))
  }, [rootScenario.id])

  const ancestors = useMemo(
    () => getAncestorIds(scenarios, selectedScenario.id),
    [selectedScenario.id],
  )

  const currentPreviewStatus =
    previewStatus.forId === selectedScenario.id
      ? previewStatus
      : { error: null, ready: false }

  useEffect(() => {
    const timer = window.setInterval(() => {
      const doc = iframeRef.current?.contentDocument
      if (!doc) return
      const data = doc.documentElement.dataset
      if (data.playgroundReady === "true") {
        setPreviewStatus({
          error: data.playgroundSetupError ?? null,
          forId: selectedScenario.id,
          ready: true,
        })
        window.clearInterval(timer)
      }
    }, 200)
    const timeout = window.setTimeout(() => window.clearInterval(timer), 20_000)
    return () => {
      window.clearInterval(timer)
      window.clearTimeout(timeout)
    }
  }, [selectedScenario.id, theme])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "/" || event.metaKey || event.ctrlKey || event.altKey) {
        return
      }
      const target = event.target as HTMLElement | null
      if (
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        target?.isContentEditable
      ) {
        return
      }
      if (!searchRef.current || !document.contains(searchRef.current)) return
      event.preventDefault()
      searchRef.current.focus()
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [])

  const updateParams = (
    mutate: (next: URLSearchParams) => void,
    replace = false,
  ) => {
    const next = new URLSearchParams(params)
    mutate(next)
    setParams(next, { replace })
  }

  const selectScenario = (id: string, openInspector = false) => {
    mainScrollRef.current?.scrollTo({ top: 0 })
    setExpandedKeys((current) =>
      Array.from(new Set([...current, ...ancestorExpandKeys(scenarios, id)])),
    )
    updateParams((next) => {
      const root = getRootScenario(scenarios, id)
      next.set("branch", root.id)
      if (id === root.id) next.delete("node")
      else next.set("node", id)

      if (openInspector) next.set("inspect", id)
      else next.delete("inspect")
    })
  }

  const handleToggleRow = (row: VisibleRow) => {
    setExpandedKeys((current) =>
      current.includes(row.key)
        ? current.filter((key) => key !== row.key)
        : [...current, row.key],
    )
  }

  const handleAddState = (subgroup?: string) => {
    void navigator.clipboard
      .writeText(
        addStatePrompt({
          root: rootScenario,
          subgroup,
          target: selectedScenario,
        }),
      )
      .then(() => {
        setCopiedPrompt(true)
        setTimeout(() => setCopiedPrompt(false), 2200)
      })
      .catch(() => {})
  }

  const setView = (nextView: string) => {
    updateParams((next) => {
      if (nextView === "canvas") {
        next.set("view", "canvas")
        next.set("branch", rootScenario.id)
      } else {
        next.delete("view")
        next.delete("inspect")
      }
    })
  }

  const globalMatches = useMemo(() => {
    if (!findQuery.trim()) return []
    return scenarios
      .filter((s) => matchesScenarioQuery(s, findQuery))
      .slice(0, 12)
  }, [findQuery])

  const previewBoxHeight = Math.max(280, Math.min(540, viewportHeight - 360))

  const focusScenario = inspectScenario ?? selectedScenario

  return (
    <div className={s.page}>
      <header className={s.topBar}>
        <div className={s.topLeft}>
          <SegmentedControl
            aria-label="Режим представления"
            options={[
              { label: "Проводник", value: "tree" },
              { label: "На холсте", value: "canvas" },
            ]}
            size="compact"
            value={view}
            onChange={setView}
          />

          <nav aria-label="Хлебные крошки" className={s.breadcrumbs}>
            {view === "tree" ? (
              <>
                <span className={s.crumbMuted}>
                  {groupLabel(rootScenario.group)}
                </span>
                {ancestors.map((id) => {
                  const scenario = scenarios.find((s) => s.id === id)
                  return scenario ? (
                    <span key={id} className={s.crumbItem}>
                      <span className={s.crumbSep}>/</span>
                      <button
                        className={s.crumbBtn}
                        type="button"
                        onClick={() => selectScenario(id)}
                      >
                        {scenario.title}
                      </button>
                    </span>
                  ) : null
                })}
                <span className={s.crumbItem}>
                  {ancestors.length > 0 ? (
                    <span className={s.crumbSep}>/</span>
                  ) : null}
                  <span className={s.crumbCurrent}>
                    {selectedScenario.title}
                  </span>
                </span>
              </>
            ) : (
              <>
                <span className={s.crumbMuted}>Холст ветки</span>
                <span className={s.crumbSep}>/</span>
                <span className={s.crumbCurrent}>{rootScenario.title}</span>
              </>
            )}
          </nav>
        </div>

        <div className={s.topRight}>
          <div className={s.themeSwitch}>
            <span className={s.smallLabel}>Интерфейс</span>
            <SegmentedControl
              aria-label="Тема интерфейса"
              options={[
                { label: "Light", value: "light" },
                { label: "Dark", value: "dark" },
                { label: "Авто", value: "system" },
              ]}
              size="compact"
              value={shellTheme}
              onChange={setShellTheme}
            />
          </div>
          <div className={s.themeSwitch}>
            <span className={s.smallLabel}>Превью</span>
            <SegmentedControl
              aria-label="Тема превью"
              options={[
                { label: "Light", value: "light" },
                { label: "Dark", value: "dark" },
              ]}
              size="compact"
              value={theme === "dark" ? "dark" : "light"}
              onChange={(value) =>
                updateParams((next) => next.set("theme", value), true)
              }
            />
          </div>
          <Link
            className={s.topBtn}
            to={`/focus/${(view === "canvas" ? focusScenario : selectedScenario).id}`}
          >
            <Maximize2Icon size={13} />В фокусе 1:1
          </Link>
          <button
            className={s.addTopBtn}
            title="Скопировать промпт для агента, чтобы добавить состояние в эту ветку"
            type="button"
            onClick={() => handleAddState()}
          >
            {copiedPrompt ? <CheckIcon size={13} /> : <PlusIcon size={13} />}
            {copiedPrompt ? "Промпт скопирован" : "Новое состояние"}
          </button>
        </div>
      </header>

      {view === "tree" ? (
        <div className={s.body}>
          <aside className={s.treePane}>
            <div className={s.brandArea}>
              <div className={s.brandRow}>
                <span className={s.logo}>P43</span>
                <div className={s.brandText}>
                  <span className={s.brandName}>Playground</span>
                  <span className={s.brandSub}>Карта экранов и состояний</span>
                </div>
              </div>
              <nav aria-label="Разделы playground" className={s.sectionLinks}>
                <Link className={s.sectionLinkActive} to="/explore">
                  Дерево
                </Link>
                <Link className={s.sectionLink} to="/board">
                  Плитка
                </Link>
                <Link className={s.sectionLink} to="/kit">
                  UI Kit
                </Link>
                <details className={s.protoDetails}>
                  <summary className={s.sectionLink}>Прототипы ▾</summary>
                  <div className={s.protoDropdown}>
                    {prototypes.map((proto) => (
                      <Link
                        key={proto.id}
                        className={s.protoItem}
                        to={`/prototypes/${proto.id}`}
                        onClick={(event) => {
                          event.currentTarget
                            .closest("details")
                            ?.removeAttribute("open")
                        }}
                      >
                        {proto.title}
                      </Link>
                    ))}
                    {prototypes.length === 0 ? (
                      <span className={s.protoEmpty}>Нет прототипов</span>
                    ) : null}
                  </div>
                </details>
              </nav>
            </div>

            <div className={s.treeControls}>
              <div className={s.treeTitleRow}>
                <span className={s.treeTitle}>Дерево экранов</span>
                <span className={s.totalBadge}>{scenarios.length}</span>
                <div className={s.expandButtons}>
                  <button
                    aria-label="Развернуть все"
                    className={s.iconBtn}
                    title="Развернуть все ветки"
                    type="button"
                    onClick={() => setExpandedKeys(defaultExpandedKeys(forest))}
                  >
                    <ChevronsUpDownIcon size={14} />
                  </button>
                  <button
                    aria-label="Свернуть все"
                    className={s.iconBtn}
                    title="Свернуть все — оставить только основные экраны"
                    type="button"
                    onClick={() => setExpandedKeys([])}
                  >
                    <ChevronsDownUpIcon size={14} />
                  </button>
                </div>
              </div>

              <div className={s.searchWrap}>
                <SearchIcon className={s.searchIcon} size={13} />
                <input
                  ref={searchRef}
                  aria-label="Поиск по дереву"
                  className={s.searchInput}
                  placeholder="Поиск по дереву…  ( / )"
                  type="text"
                  value={q}
                  onChange={(event) =>
                    updateParams((next) => {
                      if (event.target.value) next.set("q", event.target.value)
                      else next.delete("q")
                    }, true)
                  }
                />
              </div>

              <div className={s.filterRow}>
                {filterOptions.map((option) => (
                  <button
                    key={option.value}
                    className={s.filterChip}
                    data-active={filter === option.value}
                    type="button"
                    onClick={() =>
                      updateParams((next) => {
                        if (option.value === "all") next.delete("filter")
                        else next.set("filter", option.value)
                      }, true)
                    }
                  >
                    {option.label}
                  </button>
                ))}
                {q || filter !== "all" ? (
                  <button
                    className={s.resetFilterBtn}
                    type="button"
                    onClick={() =>
                      updateParams((next) => {
                        next.delete("q")
                        next.delete("filter")
                      }, true)
                    }
                  >
                    Сбросить
                  </button>
                ) : null}
              </div>
            </div>

            <div ref={treeScrollRef} className={s.treeScroll}>
              <ExplorerTree
                rows={visibleRows}
                selectedId={selectedScenario.id}
                onSelect={selectScenario}
                onToggle={handleToggleRow}
              />
            </div>

            <div className={s.treeFooter}>
              <span>↑↓ — ходить по дереву</span>
              <span>Enter — открыть</span>
              <span>/ — поиск</span>
            </div>
          </aside>

          <div ref={mainScrollRef} className={s.mainScroll}>
            <div className={s.topSplit}>
              <section
                aria-label="Превью выбранного узла"
                className={s.previewCard}
              >
                <header className={s.previewHeader}>
                  <span className={s.previewHeaderTitle}>Выбрано в дереве</span>
                  {currentPreviewStatus.error ? (
                    <span
                      className={s.statusDot}
                      data-tone="danger"
                      title={currentPreviewStatus.error}
                    >
                      Ошибка setup
                    </span>
                  ) : currentPreviewStatus.ready ? (
                    <span className={s.statusDot} data-tone="success">
                      Готово
                    </span>
                  ) : (
                    <span className={s.statusDot} data-tone="muted">
                      Загрузка…
                    </span>
                  )}
                </header>

                <div className={s.previewFrameWrap}>
                  <FitFrame
                    key={selectedScenario.id}
                    boxHeight={previewBoxHeight}
                    frameHeight={selectedScenario.height ?? 720}
                    frameWidth={selectedScenario.width ?? 400}
                    iframeRef={iframeRef}
                    src={buildScenarioFrameUrl(selectedScenario.id, { theme })}
                    theme={theme}
                    title={selectedScenario.title}
                  />
                </div>

                <div className={s.previewInfo}>
                  <div className={s.previewInfoTop}>
                    <h1 className={s.previewTitle}>{selectedScenario.title}</h1>
                    {selectedScenario.id === rootScenario.id ? (
                      <span className={s.rootChip}>базовый</span>
                    ) : null}
                  </div>
                  <div className={s.previewRoute}>
                    {selectedScenario.kind === "report"
                      ? `context-report · ${selectedScenario.reportSection ?? "overview"}`
                      : `sidepanel · #${selectedScenario.route ?? "/"}`}
                  </div>
                  {selectedScenario.description ? (
                    <p className={s.previewDesc}>
                      {selectedScenario.description}
                    </p>
                  ) : null}
                  <div className={s.previewActions}>
                    <Link
                      className={s.primaryCta}
                      to={`/focus/${selectedScenario.id}`}
                    >
                      Живой фокус 1:1 →
                    </Link>
                    <a
                      className={s.secondaryCta}
                      href={buildScenarioFrameUrl(selectedScenario.id, {
                        theme,
                      })}
                      rel="noreferrer"
                      target="_blank"
                    >
                      Новая вкладка
                    </a>
                  </div>
                </div>
              </section>

              <BranchMap
                items={branchDescendants}
                promptCopied={copiedPrompt}
                root={rootScenario}
                selectedId={selectedScenario.id}
                theme={theme}
                onAddState={handleAddState}
                onSelect={(id) => {
                  selectScenario(id)
                  treeScrollRef.current
                    ?.querySelector(`[data-row-key="s:${CSS.escape(id)}"]`)
                    ?.scrollIntoView({ block: "nearest" })
                }}
              />
            </div>

            <section aria-label="Основные экраны" className={s.siblingsSection}>
              <div className={s.siblingsHeader}>
                <h2 className={s.siblingsTitle}>
                  Основные экраны — корни дерева
                </h2>
                <span className={s.siblingsHint}>
                  {rootScenarios.length} основных экранов · клик переключает
                  ветку
                </span>
              </div>
              <div className={s.rootGrid}>
                {rootScenarios.map((root) => {
                  const stateCount = getDescendantIds(scenarios, root.id).length
                  const isActive = root.id === rootScenario.id
                  return (
                    <button
                      key={root.id}
                      className={s.rootTile}
                      data-active={isActive}
                      type="button"
                      onClick={() => {
                        selectScenario(root.id)
                        mainScrollRef.current?.scrollTo({ top: 0 })
                      }}
                    >
                      <span className={s.rootTileGroup}>
                        {groupLabel(root.group)}
                      </span>
                      <span className={s.rootTileTitle}>{root.title}</span>
                      <span className={s.rootTileMeta}>
                        {stateCount > 0
                          ? `${stateCount} состояний в ветке`
                          : "Одиночный экран"}
                      </span>
                    </button>
                  )
                })}
              </div>
            </section>
          </div>
        </div>
      ) : (
        <div className={s.canvasArea}>
          <div className={s.canvasBranchBar}>
            <label className={s.branchSelectLabel}>
              <span>Ветка на холсте</span>
              <Select
                aria-label="Ветка на холсте"
                options={rootScenarios.map((root) => ({
                  label: `${root.title} (${getDescendantIds(scenarios, root.id).length} сост.)`,
                  value: root.id,
                }))}
                value={rootScenario.id}
                variant="field"
                onChange={(event) => {
                  selectScenario(event.target.value)
                  mainScrollRef.current?.scrollTo({ top: 0 })
                }}
              />
            </label>

            <div className={s.globalFindWrap}>
              <Input
                aria-label="Найти состояние во всех ветках"
                placeholder="Перейти к любому состоянию всех веток…"
                value={findQuery}
                variant="search"
                onChange={(event) => setFindQuery(event.target.value)}
              />
              {findQuery.trim() ? (
                <div className={s.findDropdown}>
                  {globalMatches.map((match) => {
                    const root = getRootScenario(scenarios, match.id)
                    return (
                      <button
                        key={match.id}
                        className={s.findItem}
                        type="button"
                        onClick={() => {
                          setExpandedKeys((current) =>
                            Array.from(
                              new Set([
                                ...current,
                                ...ancestorExpandKeys(scenarios, match.id),
                              ]),
                            ),
                          )
                          updateParams((next) => {
                            next.set("branch", root.id)
                            next.set("node", match.id)
                            next.set("inspect", match.id)
                          })
                          setFindQuery("")
                        }}
                      >
                        <span className={s.findItemTitle}>{match.title}</span>
                        <span className={s.findItemBranch}>{root.title}</span>
                      </button>
                    )
                  })}
                  {globalMatches.length === 0 ? (
                    <div className={s.findEmpty}>Ничего не найдено</div>
                  ) : null}
                </div>
              ) : null}
            </div>
          </div>

          <CanvasBranch
            inspectScenario={inspectScenario}
            items={branchDescendants}
            promptCopied={copiedPrompt}
            root={rootScenario}
            selectedId={selectedScenario.id}
            theme={theme}
            onAddState={handleAddState}
            onCloseInspector={() =>
              updateParams((next) => next.delete("inspect"), true)
            }
            onSelect={(id) => selectScenario(id, true)}
          />
        </div>
      )}
    </div>
  )
}
