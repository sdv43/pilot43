import { buildBarSegments, getWindowUsageInfo } from "./context-usage"
import s from "./ContextWindowBar.module.css"

export function ContextWindowBar({
  categories,
  compactionThreshold = 0.8,
  contextWindow,
  thresholdWidth = 2,
  totalTokens,
  trackHeight = 8,
  testId,
}: {
  categories: readonly { color: string; id: string; tokens: number }[]
  compactionThreshold?: number
  contextWindow: null | number | undefined
  thresholdWidth?: number
  totalTokens: number
  trackHeight?: number
  testId?: string
}) {
  const usage = getWindowUsageInfo(
    totalTokens,
    contextWindow,
    compactionThreshold,
  )
  const segments = buildBarSegments(categories, usage.denominator)
  const showThreshold = usage.isWindowKnown && !usage.isOverWindow

  return (
    <div
      className={s.bar}
      data-testid={testId}
      style={{ height: `${trackHeight + 6}px` }}
    >
      <div className={s.track} style={{ height: `${trackHeight}px` }}>
        {segments.map((segment) => (
          <span
            key={segment.id}
            className={s.segment}
            data-category={segment.id}
            style={{
              backgroundColor: segment.color,
              left: `${segment.leftPercent}%`,
              width: `max(0px, calc(${segment.widthPercent}% - 1px))`,
            }}
          />
        ))}
      </div>

      {showThreshold ? (
        <span
          aria-hidden="true"
          className={s.threshold}
          data-testid={testId ? `${testId}-threshold` : undefined}
          style={{
            left: `${usage.thresholdPct}%`,
            width: `${thresholdWidth}px`,
          }}
        />
      ) : null}
    </div>
  )
}
