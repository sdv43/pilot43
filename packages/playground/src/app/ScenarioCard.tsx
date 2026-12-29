import { Badge } from "@pilot43/web/components"
import { ExternalLinkIcon, Maximize2Icon } from "lucide-react"
import { Link } from "react-router"

import type { ScenarioDefinition, ThemeMode } from "../shared/types"

import { buildScenarioFrameUrl } from "./frameUrl"
import { LazyFitFrame } from "./LazyFitFrame"
import s from "./ScenarioCard.module.css"

interface ScenarioCardProps {
  scenario: ScenarioDefinition
  theme: ThemeMode
  staticMode?: boolean
  previewHeight?: number
}

export function ScenarioCard({
  previewHeight = 410,
  scenario,
  staticMode = false,
  theme,
}: ScenarioCardProps) {
  const width = scenario.width ?? 400
  const height = scenario.height ?? 720
  const src = buildScenarioFrameUrl(scenario.id, { staticMode, theme })

  return (
    <article className={s.card} id={scenario.id}>
      <header className={s.header}>
        <div className={s.titleBlock}>
          <h3 className={s.title}>{scenario.title}</h3>
          <span className={s.route}>
            {scenario.kind === "report"
              ? `context-report · ${scenario.reportSection ?? "overview"}`
              : `sidepanel · #${scenario.route ?? "/"}`}
          </span>
        </div>
        <div className={s.actions}>
          <Link
            aria-label={`Открыть ${scenario.title} в фокусе`}
            className={s.iconLink}
            title="Открыть в фокусе"
            to={`/focus/${scenario.id}`}
          >
            <Maximize2Icon size={14} />
          </Link>
          <a
            aria-label={`Открыть ${scenario.title} в отдельной вкладке`}
            className={s.iconLink}
            href={src}
            rel="noreferrer"
            target="_blank"
            title="Открыть фрейм в новой вкладке"
          >
            <ExternalLinkIcon size={14} />
          </a>
        </div>
      </header>

      <Link className={s.preview} to={`/focus/${scenario.id}`}>
        <LazyFitFrame
          boxHeight={previewHeight}
          frameHeight={height}
          frameWidth={width}
          src={src}
          theme={theme}
          title={scenario.title}
        />
      </Link>

      <footer className={s.footer}>
        {scenario.tags?.slice(0, 3).map((tag) => (
          <Badge key={tag} as="span" tone="neutral">
            {tag}
          </Badge>
        ))}
        <span className={s.size}>
          {width}×{height}
        </span>
      </footer>
    </article>
  )
}
