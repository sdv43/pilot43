import type { PointerEvent, WheelEvent } from "react"

import {
  ExternalLinkIcon,
  Maximize2Icon,
  PlusIcon,
  RotateCcwIcon,
  XIcon,
} from "lucide-react"
import { useEffect, useMemo, useRef, useState } from "react"
import { Link } from "react-router"

import type { ScenarioDefinition, ThemeMode } from "../../shared/types"

import { groupBySubgroup, scenarioBadge } from "../../shared/tree"
import { FitFrame } from "../FitFrame"
import { buildScenarioFrameUrl } from "../frameUrl"
import s from "./CanvasBranch.module.css"
import { layoutBranch } from "./layoutBranch"

interface CanvasBranchProps {
  root: ScenarioDefinition
  items: ScenarioDefinition[]
  selectedId: string
  inspectScenario: null | ScenarioDefinition
  theme: ThemeMode
  onSelect: (id: string) => void
  onCloseInspector: () => void
  onAddState: (subgroup?: string) => void
  promptCopied: boolean
}

interface DragState {
  pointerId: number
  startX: number
  startY: number
  originX: number
  originY: number
}

export function CanvasBranch({
  inspectScenario,
  items,
  onAddState,
  onCloseInspector,
  onSelect,
  promptCopied,
  root,
  selectedId,
  theme,
}: CanvasBranchProps) {
  const groups = useMemo(() => groupBySubgroup(items), [items])
  const layout = useMemo(() => layoutBranch(groups), [groups])

  const wrapRef = useRef<HTMLDivElement>(null)
  const dragRef = useRef<DragState | null>(null)
  const [containerSize, setContainerSize] = useState({ h: 800, w: 1200 })
  const [zoomMode, setZoomMode] = useState<"fit" | number>("fit")
  const [pan, setPan] = useState({ x: 0, y: 0 })
  const [isDragging, setIsDragging] = useState(false)

  useEffect(() => {
    const node = wrapRef.current
    if (!node) return
    const observer = new ResizeObserver(() => {
      setContainerSize({ h: node.clientHeight, w: node.clientWidth })
    })
    observer.observe(node)
    return () => observer.disconnect()
  }, [])

  const resolvedZoom =
    zoomMode === "fit"
      ? containerSize.w > 40 && containerSize.h > 40
        ? Math.min(
            1,
            (containerSize.w - 56) / layout.width,
            (containerSize.h - 56) / layout.height,
          )
        : 0.8
      : zoomMode

  const handlePointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return
    const target = event.target as HTMLElement | null
    if (target?.closest("[data-node-card], [data-inspector]")) return

    setZoomMode(resolvedZoom)
    dragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      originX: pan.x,
      originY: pan.y,
    }
    setIsDragging(true)
    event.currentTarget.setPointerCapture(event.pointerId)
  }

  const handlePointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current
    if (!drag || drag.pointerId !== event.pointerId) return
    setPan({
      x: drag.originX + (event.clientX - drag.startX),
      y: drag.originY + (event.clientY - drag.startY),
    })
  }

  const handlePointerUp = (event: PointerEvent<HTMLDivElement>) => {
    if (dragRef.current?.pointerId !== event.pointerId) return
    dragRef.current = null
    setIsDragging(false)
    try {
      event.currentTarget.releasePointerCapture(event.pointerId)
    } catch {
      // Pointer capture may already be released.
    }
  }

  const handleWheel = (event: WheelEvent<HTMLDivElement>) => {
    if (event.ctrlKey || event.metaKey) {
      const factor = event.deltaY < 0 ? 1.08 : 0.92
      setZoomMode(Math.min(2, Math.max(0.2, resolvedZoom * factor)))
      return
    }
    setPan((current) => ({
      x: current.x - event.deltaX,
      y: current.y - event.deltaY,
    }))
  }

  const changeZoom = (factor: number) => {
    setZoomMode(Math.min(2, Math.max(0.2, resolvedZoom * factor)))
  }

  return (
    <div
      ref={wrapRef}
      className={s.canvasWrap}
      data-dragging={isDragging}
      onPointerCancel={handlePointerUp}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onWheel={handleWheel}
    >
      <div className={s.zoomToolbar} data-node-card="true">
        <button
          aria-label="Уменьшить"
          className={s.zoomBtn}
          type="button"
          onClick={() => changeZoom(0.85)}
        >
          −
        </button>
        <span className={s.zoomValue}>{Math.round(resolvedZoom * 100)}%</span>
        <button
          aria-label="Увеличить"
          className={s.zoomBtn}
          type="button"
          onClick={() => changeZoom(1.18)}
        >
          +
        </button>
        <button
          className={s.fitBtn}
          title="Вписать ветку в экран"
          type="button"
          onClick={() => {
            setPan({ x: 0, y: 0 })
            setZoomMode("fit")
          }}
        >
          <RotateCcwIcon size={12} />
          Вписать
        </button>
      </div>

      <div
        className={s.world}
        style={{
          height: layout.height,
          transform: `translate(calc(-50% + ${pan.x}px), calc(-50% + ${pan.y}px)) scale(${resolvedZoom})`,
          width: layout.width,
        }}
      >
        <svg
          aria-hidden="true"
          className={s.svg}
          height={layout.height}
          viewBox={`0 0 ${layout.width} ${layout.height}`}
          width={layout.width}
        >
          {layout.solidPaths.map((d) => (
            <path
              key={d}
              d={d}
              fill="none"
              stroke="var(--border-strong)"
              strokeWidth={2}
            />
          ))}
          {layout.dashedPaths.map((d) => (
            <path
              key={d}
              d={d}
              fill="none"
              stroke="var(--border-strong)"
              strokeDasharray="4 4"
              strokeWidth={1.6}
            />
          ))}
        </svg>

        <article
          className={s.rootCard}
          data-node-card="true"
          data-selected={selectedId === root.id}
          style={{
            height: layout.root.h,
            left: layout.root.x,
            top: layout.root.y,
            width: layout.root.w,
          }}
        >
          <button
            className={s.rootCardBtn}
            type="button"
            onClick={() => onSelect(root.id)}
          >
            <div className={s.rootThumb}>
              <FitFrame
                boxHeight={210}
                frameHeight={root.height ?? 720}
                frameWidth={root.width ?? 400}
                src={buildScenarioFrameUrl(root.id, { theme })}
                theme={theme}
                title={root.title}
              />
            </div>
            <div className={s.rootBody}>
              <span className={s.baseBadge}>базовый экран</span>
              <h2 className={s.rootTitle}>{root.title}</h2>
              <span className={s.rootRoute}>
                {root.kind === "report"
                  ? `context-report · ${root.reportSection ?? "overview"}`
                  : `#${root.route ?? "/"}`}
              </span>
              <p className={s.rootDesc}>
                {root.description ??
                  "Основной экран в стандартном состоянии. Ниже — его дочерние состояния."}
              </p>
              <div className={s.rootMeta}>
                <span>{items.length} состояний в ветке</span>
                <span>Клик — открыть справа →</span>
              </div>
            </div>
          </button>
        </article>

        {groups.length === 0 ? (
          <button
            className={s.emptyRootAdd}
            data-node-card="true"
            style={{
              height: layout.rootAction.h,
              left: layout.rootAction.x,
              top: layout.rootAction.y,
              width: layout.rootAction.w,
            }}
            type="button"
            onClick={() => onAddState()}
          >
            <PlusIcon size={14} />
            {promptCopied
              ? "Промпт скопирован!"
              : "+ Добавить первое состояние в ветку"}
          </button>
        ) : null}

        {layout.columns.map((column) => {
          const group = groups.find((g) => g.label === column.label)
          return (
            <div key={column.label}>
              <div
                className={s.groupHeader}
                data-node-card="true"
                style={{
                  height: column.header.h,
                  left: column.header.x,
                  top: column.header.y,
                  width: column.header.w,
                }}
              >
                <span className={s.groupTitle}>{column.label}</span>
                <span className={s.groupCount}>
                  {group?.items.length ?? column.items.length}
                </span>
              </div>

              {column.items.map((item) => {
                const badge = scenarioBadge(item.scenario)
                const isSelected = item.scenario.id === selectedId
                const isInspected = item.scenario.id === inspectScenario?.id
                return (
                  <div
                    key={item.scenario.id}
                    className={s.nodeCard}
                    data-inspected={isInspected}
                    data-node-card="true"
                    data-selected={isSelected}
                    data-testid={`canvas-item-${item.scenario.id}`}
                    style={{
                      height: item.box.h,
                      left: item.box.x,
                      top: item.box.y,
                      width: item.box.w,
                    }}
                  >
                    <div className={s.nodeThumb}>
                      <FitFrame
                        boxHeight={100}
                        frameHeight={item.scenario.height ?? 720}
                        frameWidth={item.scenario.width ?? 400}
                        src={buildScenarioFrameUrl(item.scenario.id, {
                          theme,
                        })}
                        theme={theme}
                        title={item.scenario.title}
                      />
                    </div>
                    <div className={s.nodeBody}>
                      <button
                        className={s.nodeTitleBtn}
                        title={item.scenario.title}
                        type="button"
                        onClick={() => onSelect(item.scenario.id)}
                      >
                        {item.scenario.title}
                      </button>
                      <div className={s.nodeFooter}>
                        <span className={s.badge} data-tone={badge.tone}>
                          {badge.label}
                        </span>
                        <Link
                          aria-label={`Открыть ${item.scenario.title} в фокусе`}
                          className={s.focusLink}
                          title="В фокусе 1:1"
                          to={`/focus/${item.scenario.id}`}
                        >
                          <Maximize2Icon size={12} />
                        </Link>
                      </div>
                    </div>
                  </div>
                )
              })}

              <button
                className={s.actionCard}
                data-node-card="true"
                style={{
                  height: column.action.h,
                  left: column.action.x,
                  top: column.action.y,
                  width: column.action.w,
                }}
                title={`Копировать промпт для нового состояния в подгруппу «${column.label}»`}
                type="button"
                onClick={() => onAddState(column.label)}
              >
                <PlusIcon size={13} />
                {promptCopied
                  ? "Промпт скопирован!"
                  : "Добавить состояние в группу"}
              </button>
            </div>
          )
        })}
      </div>

      <div className={s.hintBar} data-node-card="true">
        Перетаскивание фона — панорама · колесо — прокрутка · Ctrl+колесо — зум
        · клик по карточке — превью справа
      </div>

      {inspectScenario ? (
        <aside className={s.inspector} data-inspector="true">
          <header className={s.inspectorHeader}>
            <div className={s.inspectorTitleBlock}>
              <span className={s.inspectorCaption}>Превью состояния</span>
              <span className={s.inspectorTitle}>{inspectScenario.title}</span>
            </div>
            <button
              aria-label="Закрыть инспектор"
              className={s.closeBtn}
              type="button"
              onClick={onCloseInspector}
            >
              <XIcon size={15} />
            </button>
          </header>

          <div className={s.inspectorPreview}>
            <FitFrame
              key={inspectScenario.id}
              boxHeight={Math.max(260, containerSize.h - 230)}
              frameHeight={inspectScenario.height ?? 720}
              frameWidth={inspectScenario.width ?? 400}
              src={buildScenarioFrameUrl(inspectScenario.id, { theme })}
              theme={theme}
              title={inspectScenario.title}
            />
          </div>

          <footer className={s.inspectorFooter}>
            <Link className={s.focusCta} to={`/focus/${inspectScenario.id}`}>
              <ExternalLinkIcon size={13} />
              Открыть в фокусе 1:1
            </Link>
            <button
              className={s.addFromBtn}
              type="button"
              onClick={() => onAddState(inspectScenario.subgroup)}
            >
              <PlusIcon size={13} />
              {promptCopied ? "Скопировано" : "Состояние отсюда"}
            </button>
          </footer>
        </aside>
      ) : null}
    </div>
  )
}
