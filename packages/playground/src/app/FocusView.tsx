import {
  Badge,
  Button,
  SegmentedControl,
  Select,
} from "@pilot43/web/components"
import { ExternalLinkIcon, RotateCcwIcon } from "lucide-react"
import { useEffect, useRef, useState } from "react"
import { Link, useNavigate, useParams, useSearchParams } from "react-router"

import type { ScenarioDefinition, ThemeMode } from "../shared/types"

import { scenarios } from "../shared/scenarios"
import { groupLabel, scenarioGroups } from "../shared/scenarios/groups"
import { getRootScenario } from "../shared/tree"
import { FitFrame } from "./FitFrame"
import s from "./FocusView.module.css"
import { buildScenarioFrameUrl } from "./frameUrl"
import { effectiveShellTheme, useShellTheme } from "./theme"

export function FocusView() {
  const { scenarioId } = useParams()
  const scenario = scenarios.find((item) => item.id === scenarioId)

  if (!scenario) {
    return (
      <div className={s.notFound}>
        <h2>Сценарий не найден</h2>
        <p>Возможно, ссылка устарела или сценарий переименован.</p>
        <Link to="/board">Вернуться на доску экранов</Link>
      </div>
    )
  }

  return <FocusInner key={scenario.id} scenario={scenario} />
}

function FocusInner({ scenario }: { scenario: ScenarioDefinition }) {
  const navigate = useNavigate()
  const shellTheme = useShellTheme()
  const [params, setParams] = useSearchParams()
  const themeParam = params.get("theme")
  const theme: ThemeMode =
    themeParam === "dark" || themeParam === "light" || themeParam === "system"
      ? themeParam
      : effectiveShellTheme(shellTheme)
  const themeQuery = themeParam ? `?theme=${themeParam}` : ""
  const rootScenario = getRootScenario(scenarios, scenario.id)
  const treeParams = new URLSearchParams({ branch: rootScenario.id })
  if (scenario.id !== rootScenario.id) treeParams.set("node", scenario.id)
  if (themeParam) treeParams.set("theme", themeParam)
  const treeHref = `/explore?${treeParams.toString()}`

  const defaultWidth = scenario.width ?? 400
  const defaultHeight = scenario.height ?? 720

  const [width, setWidth] = useState(defaultWidth)
  const [height, setHeight] = useState(defaultHeight)
  const [scaleMode, setScaleMode] = useState<
    "0.5" | "0.75" | "1" | "1.25" | "auto"
  >("auto")
  const [staticMode, setStaticMode] = useState(false)
  const [resetKey, setResetKey] = useState(0)
  const [frameStatus, setFrameStatus] = useState<{
    ready: boolean
    error: null | string
  }>({ error: null, ready: false })

  const iframeRef = useRef<HTMLIFrameElement>(null)

  const groupItems = scenarios.filter((item) => item.group === scenario.group)
  const currentIndex = groupItems.findIndex((item) => item.id === scenario.id)
  const prevItem =
    groupItems[(currentIndex - 1 + groupItems.length) % groupItems.length]
  const nextItem = groupItems[(currentIndex + 1) % groupItems.length]

  useEffect(() => {
    const timer = window.setInterval(() => {
      const doc = iframeRef.current?.contentDocument
      if (!doc) return
      const data = doc.documentElement.dataset
      if (data.playgroundReady === "true") {
        setFrameStatus({
          error: data.playgroundSetupError ?? null,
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
  }, [resetKey, scenario.id, staticMode, theme, width, height])

  const setTheme = (nextTheme: ThemeMode) => {
    const next = new URLSearchParams(params)
    next.set("theme", nextTheme)
    setParams(next, { replace: true })
  }

  const src = buildScenarioFrameUrl(scenario.id, { staticMode, theme })
  const widths =
    scenario.kind === "report" ? [640, 960, 1200, 1440] : [320, 375, 400, 480]

  return (
    <div className={s.page}>
      <header className={s.header}>
        <div className={s.headerMain}>
          <Link className={s.backLink} to={treeHref}>
            ← Дерево
          </Link>
          <div className={s.titleBlock}>
            <div className={s.titleRow}>
              <h1 className={s.h1}>{scenario.title}</h1>
              {frameStatus.error ? (
                <Badge dot title={frameStatus.error} tone="danger">
                  Ошибка setup
                </Badge>
              ) : frameStatus.ready ? (
                <Badge dot tone="success">
                  Готово
                </Badge>
              ) : (
                <Badge dot tone="neutral">
                  Загрузка…
                </Badge>
              )}
            </div>
            <p className={s.description}>
              {scenario.description ??
                `${groupLabel(scenario.group)} · ${scenario.id}`}
            </p>
          </div>
        </div>

        <div className={s.headerActions}>
          <div className={s.stepNav}>
            {prevItem ? (
              <Link
                className={s.stepLink}
                title={`Предыдущее: ${prevItem.title}`}
                to={`/focus/${prevItem.id}${themeQuery}`}
              >
                ← {prevItem.title}
              </Link>
            ) : null}
            {nextItem ? (
              <Link
                className={s.stepLink}
                title={`Следующее: ${nextItem.title}`}
                to={`/focus/${nextItem.id}${themeQuery}`}
              >
                {nextItem.title} →
              </Link>
            ) : null}
          </div>
          <a
            className={s.standaloneLink}
            href={src}
            rel="noreferrer"
            target="_blank"
          >
            <ExternalLinkIcon size={13} />
            Отдельно
          </a>
        </div>
      </header>

      <div className={s.toolbar}>
        <SegmentedControl
          aria-label="Тема"
          options={[
            { label: "Light", value: "light" },
            { label: "Dark", value: "dark" },
            { label: "System", value: "system" },
          ]}
          size="compact"
          value={theme}
          onChange={(value) => setTheme(value)}
        />

        <div className={s.sizeGroup}>
          {widths.map((preset) => (
            <button
              key={preset}
              className={s.smallBtn}
              data-active={width === preset}
              type="button"
              onClick={() => setWidth(preset)}
            >
              {preset}
            </button>
          ))}
          <label className={s.sizeField}>
            <span>W</span>
            <input
              aria-label="Ширина превью"
              max={2400}
              min={240}
              type="number"
              value={width}
              onChange={(event) =>
                setWidth(Math.max(240, Number(event.target.value) || 240))
              }
            />
          </label>
          <label className={s.sizeField}>
            <span>H</span>
            <input
              aria-label="Высота превью"
              max={2000}
              min={360}
              type="number"
              value={height}
              onChange={(event) =>
                setHeight(Math.max(360, Number(event.target.value) || 360))
              }
            />
          </label>
        </div>

        <SegmentedControl
          aria-label="Масштаб"
          options={[
            { label: "Вписать", value: "auto" },
            { label: "50%", value: "0.5" },
            { label: "75%", value: "0.75" },
            { label: "100%", value: "1" },
            { label: "125%", value: "1.25" },
          ]}
          size="compact"
          value={scaleMode}
          onChange={(value) => setScaleMode(value)}
        />

        <button
          className={s.smallBtn}
          data-active={staticMode}
          type="button"
          onClick={() => setStaticMode((value) => !value)}
        >
          Без анимаций
        </button>

        <Button
          icon={<RotateCcwIcon size={13} />}
          size="small"
          variant="secondary"
          onClick={() => {
            setFrameStatus({ error: null, ready: false })
            setResetKey((key) => key + 1)
          }}
        >
          Сбросить
        </Button>
      </div>

      <div className={s.body}>
        <aside className={s.statesPanel}>
          <div className={s.statesGroupSelect}>
            <span className={s.panelLabel}>{groupLabel(scenario.group)}</span>
            <Select
              aria-label="Группа состояний"
              options={scenarioGroups.map((item) => ({
                label: item.label,
                value: item.id,
              }))}
              value={scenario.group}
              variant="chip"
              onChange={(event) => {
                const nextGroup = event.target.value
                const first = scenarios.find((item) => item.group === nextGroup)
                if (first) void navigate(`/focus/${first.id}`)
              }}
            />
          </div>
          <nav aria-label="Состояния экрана" className={s.statesList}>
            {groupItems.map((item) => (
              <Link
                key={item.id}
                className={s.stateItem}
                data-active={item.id === scenario.id}
                to={`/focus/${item.id}${themeQuery}`}
              >
                <span className={s.stateTitle}>{item.title}</span>
                {item.tags?.includes("error") ||
                item.tags?.includes("danger") ? (
                  <span className={s.stateDot} data-tone="danger" />
                ) : item.tags?.includes("menu") ||
                  item.tags?.includes("dialog") ? (
                  <span className={s.stateDot} data-tone="accent" />
                ) : null}
              </Link>
            ))}
          </nav>
        </aside>

        <main className={s.stage}>
          <FitFrame
            key={`${scenario.id}-${resetKey}-${staticMode}`}
            frameHeight={height}
            frameWidth={width}
            iframeRef={iframeRef}
            mode={scaleMode === "auto" ? "fit" : "scale"}
            scale={scaleMode === "auto" ? 1 : Number(scaleMode)}
            src={src}
            theme={theme}
            title={scenario.title}
          />
        </main>
      </div>
    </div>
  )
}
