/** `172000` → `"172.0k"`, `14000` → `"14.0k"`, `980` → `"980"`, `0` → `"0"`. */
export function formatCompactTokens(count: number): string {
  const safe = Number.isFinite(count) && count > 0 ? count : 0

  if (safe < 1000) {
    return String(Math.round(safe))
  }

  if (safe < 1_000_000) {
    return `${(safe / 1000).toFixed(1)}k`
  }

  return `${(safe / 1_000_000).toFixed(1)}M`
}

export interface WindowUsageInfo {
  contextWindow: null | number
  denominator: number
  isHigh: boolean
  isOverWindow: boolean
  isWindowKnown: boolean
  overTokens: number
  percentOfWindow: null | number
  thresholdPct: number
}

export function getWindowUsageInfo(
  totalTokens: number,
  contextWindow: null | number | undefined,
  compactionThreshold = 0.8,
): WindowUsageInfo {
  const isWindowKnown =
    typeof contextWindow === "number" &&
    Number.isFinite(contextWindow) &&
    contextWindow > 0
  const windowSize = isWindowKnown ? contextWindow : null
  const percentOfWindow = windowSize
    ? Math.round((totalTokens / windowSize) * 100)
    : null
  const thresholdPct = Math.round(compactionThreshold * 100)
  const isOverWindow = windowSize !== null && totalTokens > windowSize
  const isHigh =
    windowSize !== null &&
    !isOverWindow &&
    percentOfWindow !== null &&
    percentOfWindow >= thresholdPct
  const denominator =
    windowSize !== null && !isOverWindow ? windowSize : Math.max(1, totalTokens)

  return {
    contextWindow: windowSize,
    denominator,
    isHigh,
    isOverWindow,
    isWindowKnown: windowSize !== null,
    overTokens: windowSize !== null ? Math.max(0, totalTokens - windowSize) : 0,
    percentOfWindow,
    thresholdPct,
  }
}

export interface BarSegmentGeometry {
  color: string
  id: string
  leftPercent: number
  widthPercent: number
}

/**
 * Positions colored segments along the track with 1px gaps between them.
 * `denominator` is the window size normally (leaving a free tail) and the
 * used total when the window is unknown or exceeded (bar fills completely).
 */
export function buildBarSegments(
  categories: readonly { color: string; id: string; tokens: number }[],
  denominator: number,
): BarSegmentGeometry[] {
  const safeDenominator = denominator > 0 ? denominator : 1
  let cumulative = 0
  const segments: BarSegmentGeometry[] = []

  for (const category of categories) {
    if (category.tokens <= 0) {
      continue
    }

    const leftPercent = (cumulative / safeDenominator) * 100
    cumulative += category.tokens
    segments.push({
      color: category.color,
      id: category.id,
      leftPercent,
      widthPercent: (category.tokens / safeDenominator) * 100,
    })
  }

  return segments
}
