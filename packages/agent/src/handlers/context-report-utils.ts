/**
 * Distributes an integer `total` across `weights` proportionally (largest
 * remainder method), so rounded parts always sum to `total`. Deterministic:
 * ties go to the earlier index, and zero weights never receive a share.
 */
export function allocateTokens(
  weights: readonly number[],
  total: number,
): number[] {
  const target = Math.max(0, Math.round(total))
  const clean = weights.map((weight) =>
    Number.isFinite(weight) && weight > 0 ? weight : 0,
  )
  const sum = clean.reduce((acc, value) => acc + value, 0)

  if (target === 0 || sum === 0) {
    return clean.map(() => 0)
  }

  const exact = clean.map((weight) => (weight / sum) * target)
  const result = exact.map(Math.floor)
  let remainder = target - result.reduce((acc, value) => acc + value, 0)
  const order = exact
    .map((value, index) => ({ frac: value - Math.floor(value), index }))
    .sort((left, right) => right.frac - left.frac || left.index - right.index)
  let cursor = 0

  while (remainder > 0) {
    const entry = order[cursor % order.length]

    if (!entry) {
      break
    }

    if (clean[entry.index] !== 0) {
      result[entry.index] = (result[entry.index] ?? 0) + 1
      remainder -= 1
    }

    cursor += 1
  }

  return result
}

/** Integer percentages (0–100) summing to 100 for a non-empty total. */
export function allocateIntegerPercents(weights: readonly number[]): number[] {
  return allocateTokens(weights, 100)
}

/** Shares in tenths of a percent (integers summing to 1000) for 1-decimal %. */
export function allocatePercentTenths(weights: readonly number[]): number[] {
  return allocateTokens(weights, 1000)
}

/** Compact token count matching the UI's `formatTokenCount` (`1.6k`, `980`). */
export function formatCompactTokens(count: number): string {
  if (count < 1000) {
    return String(Math.round(count))
  }

  const thousands = Math.round(count / 100) / 10

  if (thousands < 1000) {
    return `${Number.isInteger(thousands) ? thousands.toFixed(0) : thousands.toFixed(1)}k`
  }

  const millions = Math.round(count / 100_000) / 10

  return `${Number.isInteger(millions) ? millions.toFixed(0) : millions.toFixed(1)}M`
}

export function byteLength(text: string): number {
  return new TextEncoder().encode(text).length
}
