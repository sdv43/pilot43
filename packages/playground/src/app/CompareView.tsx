import { Badge, SegmentedControl } from "@pilot43/web/components"
import {
  CheckIcon,
  CopyIcon,
  ExternalLinkIcon,
  RotateCcwIcon,
} from "lucide-react"
import { useEffect, useState } from "react"
import { Link, useParams, useSearchParams } from "react-router"

import type {
  PrototypeDefinition,
  PrototypeState,
  PrototypeVariant,
  ThemeMode,
} from "../shared/types"

import { getPrototype } from "../shared/prototype-registry"
import s from "./CompareView.module.css"
import { FitFrame } from "./FitFrame"
import { buildPrototypeFrameUrl } from "./frameUrl"
import { refinePrototypePrompt } from "./promptTemplates"
import { effectiveShellTheme, useShellTheme } from "./theme"

export function CompareView() {
  const { prototypeId } = useParams()
  const prototype = prototypeId ? getPrototype(prototypeId) : undefined

  if (!prototype) {
    return (
      <div className={s.notFound}>
        <h2>Прототип не найден</h2>
        <p>
          Создайте папку в `packages/playground/src/prototypes/&lt;slug&gt;/` с
          `index.ts` и `export default definePrototype(...)` — она появится
          здесь автоматически.
        </p>
        <Link to="/board">На доску экранов</Link>
      </div>
    )
  }

  return <CompareInner key={prototype.id} prototype={prototype} />
}

function CompareInner({ prototype }: { prototype: PrototypeDefinition }) {
  const [params, setParams] = useSearchParams()
  const states = prototype.states
  const firstStateId = states[0]?.id ?? "default"
  const stateId = states.some((item) => item.id === params.get("state"))
    ? (params.get("state") ?? firstStateId)
    : firstStateId
  const shellTheme = useShellTheme()
  const themeParam = params.get("theme")
  const theme: ThemeMode =
    themeParam === "dark" || themeParam === "light"
      ? themeParam
      : effectiveShellTheme(shellTheme)
  const mode = params.get("mode") === "matrix" ? "matrix" : "compare"
  const width = Number(params.get("width")) || prototype.width || 400
  const height = prototype.height || 720

  const [resetKey, setResetKey] = useState(0)
  const [copied, setCopied] = useState(false)

  const updateParam = (key: string, value: null | string) => {
    const next = new URLSearchParams(params)
    if (value === null || value === "") next.delete(key)
    else next.set(key, value)
    setParams(next, { replace: true })
  }

  const copyPrompt = () => {
    void navigator.clipboard
      .writeText(refinePrototypePrompt(prototype))
      .then(() => {
        setCopied(true)
        setTimeout(() => setCopied(false), 2000)
      })
      .catch(() => {})
  }

  return (
    <div className={s.page}>
      <header className={s.topBar}>
        <div className={s.headingRow}>
          <div className={s.heading}>
            <div className={s.titleLine}>
              <h1 className={s.h1}>{prototype.title}</h1>
              <Badge
                tone={prototype.status === "chosen" ? "success" : "accent"}
              >
                {prototype.status === "chosen"
                  ? "Выбран"
                  : `Черновик · ${prototype.variants.length} варианта`}
              </Badge>
            </div>
            <p className={s.description}>{prototype.description}</p>
          </div>
          <div className={s.headerButtons}>
            <button className={s.ghostBtn} type="button" onClick={copyPrompt}>
              {copied ? <CheckIcon size={14} /> : <CopyIcon size={14} />}
              {copied ? "Промпт скопирован" : "Промпт для доработки"}
            </button>
          </div>
        </div>

        <div className={s.controlsRow}>
          <div
            aria-label="Состояние всех вариантов"
            className={s.stateButtons}
            role="group"
          >
            {states.map((state) => (
              <button
                key={state.id}
                className={s.stateBtn}
                data-active={state.id === stateId}
                title={state.description}
                type="button"
                onClick={() => updateParam("state", state.id)}
              >
                {state.label}
              </button>
            ))}
          </div>

          <div className={s.rightControls}>
            <SegmentedControl
              aria-label="Режим просмотра"
              options={[
                { label: "Бок о бок", value: "compare" },
                { label: "Матрица состояний", value: "matrix" },
              ]}
              size="compact"
              value={mode}
              onChange={(value) =>
                updateParam("mode", value === "compare" ? null : value)
              }
            />
            <SegmentedControl
              aria-label="Тема"
              options={[
                { label: "Light", value: "light" },
                { label: "Dark", value: "dark" },
              ]}
              size="compact"
              value={theme}
              onChange={(value) => updateParam("theme", value)}
            />
            <label className={s.widthLabel}>
              <span>Ширина</span>
              <input
                aria-label="Ширина превью"
                max={1440}
                min={280}
                type="number"
                value={width}
                onChange={(event) => {
                  const next = Math.max(280, Number(event.target.value) || 400)
                  updateParam("width", String(next))
                }}
              />
            </label>
            <button
              className={s.ghostBtn}
              type="button"
              onClick={() => setResetKey((key) => key + 1)}
            >
              <RotateCcwIcon size={13} />
              Сбросить
            </button>
          </div>
        </div>
      </header>

      {mode === "compare" ? (
        <div
          className={s.compareGrid}
          style={{
            gridTemplateColumns: `repeat(${prototype.variants.length}, minmax(0, 1fr))`,
          }}
        >
          {prototype.variants.map((variant) => (
            <VariantColumn
              key={`${variant.id}-${resetKey}`}
              height={height}
              prototype={prototype}
              stateId={stateId}
              theme={theme}
              variant={variant}
              width={width}
            />
          ))}
        </div>
      ) : (
        <div className={s.matrixWrap}>
          {states.map((state) => (
            <MatrixRow
              key={`${state.id}-${resetKey}`}
              height={height}
              prototype={prototype}
              state={state}
              theme={theme}
              width={width}
            />
          ))}
        </div>
      )}
    </div>
  )
}

function useViewportHeight(): number {
  const [height, setHeight] = useState(() => window.innerHeight)

  useEffect(() => {
    const handleResize = () => setHeight(window.innerHeight)
    window.addEventListener("resize", handleResize)
    return () => window.removeEventListener("resize", handleResize)
  }, [])

  return height
}

function VariantColumn({
  height,
  prototype,
  stateId,
  theme,
  variant,
  width,
}: {
  height: number
  prototype: PrototypeDefinition
  stateId: string
  theme: ThemeMode
  variant: PrototypeVariant
  width: number
}) {
  const storageKey = `playground:notes:${prototype.id}:${variant.id}`
  const [notes, setNotes] = useState(() => {
    try {
      return window.localStorage.getItem(storageKey) ?? ""
    } catch {
      return ""
    }
  })

  const viewportHeight = useViewportHeight()

  const src = buildPrototypeFrameUrl({
    protoId: prototype.id,
    stateId,
    theme,
    variantId: variant.id,
  })

  return (
    <section className={s.column}>
      <div className={s.variantHeader}>
        <div className={s.variantTitleRow}>
          <h2 className={s.h2}>{variant.label}</h2>
          <a
            className={s.openLink}
            href={src}
            rel="noreferrer"
            target="_blank"
            title="Открыть вариант в отдельной вкладке"
          >
            <ExternalLinkIcon size={13} />
          </a>
        </div>
        <p className={s.variantSummary}>{variant.summary}</p>
        {variant.pros?.length || variant.cons?.length ? (
          <div className={s.prosCons}>
            {variant.pros?.map((pro) => (
              <span key={pro} className={s.pro}>
                + {pro}
              </span>
            ))}
            {variant.cons?.map((con) => (
              <span key={con} className={s.con}>
                − {con}
              </span>
            ))}
          </div>
        ) : null}
      </div>

      <FitFrame
        key={stateId}
        boxHeight={Math.max(380, viewportHeight - 360)}
        frameHeight={height}
        frameWidth={width}
        src={src}
        theme={theme}
        title={`${prototype.title} — ${variant.label}`}
      />

      <label className={s.notesLabel}>
        <span className={s.notesCaption}>Мои заметки к варианту</span>
        <textarea
          className={s.notesInput}
          placeholder="Что нравится / что поправить…"
          rows={2}
          value={notes}
          onChange={(event) => {
            setNotes(event.target.value)
            try {
              window.localStorage.setItem(storageKey, event.target.value)
            } catch {
              // localStorage can be unavailable in restricted contexts.
            }
          }}
        />
      </label>
    </section>
  )
}

function MatrixRow({
  height,
  prototype,
  state,
  theme,
  width,
}: {
  height: number
  prototype: PrototypeDefinition
  state: PrototypeState
  theme: ThemeMode
  width: number
}) {
  return (
    <section className={s.matrixRow}>
      <div className={s.matrixRowHeader}>
        <h3 className={s.matrixTitle}>{state.label}</h3>
        {state.description ? (
          <span className={s.matrixDesc}>{state.description}</span>
        ) : null}
      </div>
      <div
        className={s.matrixCells}
        style={{
          gridTemplateColumns: `repeat(${prototype.variants.length}, minmax(0, 1fr))`,
        }}
      >
        {prototype.variants.map((variant) => (
          <div key={variant.id} className={s.matrixCell}>
            <span className={s.matrixVariantLabel}>{variant.label}</span>
            <FitFrame
              frameHeight={height}
              frameWidth={width}
              src={buildPrototypeFrameUrl({
                protoId: prototype.id,
                stateId: state.id,
                theme,
                variantId: variant.id,
              })}
              theme={theme}
              title={`${variant.label} — ${state.label}`}
            />
          </div>
        ))}
      </div>
    </section>
  )
}
