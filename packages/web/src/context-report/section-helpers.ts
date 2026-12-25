export function getWindowUsedClass(
  totalTokens: number,
  contextWindow: null | number,
  warningClass: string,
  overClass: string,
  compactionThreshold = 0.8,
): string | undefined {
  if (!contextWindow) {
    return undefined
  }
  if (totalTokens > contextWindow) {
    return overClass
  }
  if (totalTokens >= contextWindow * compactionThreshold) {
    return warningClass
  }
  return undefined
}

export function sumTokens(items: readonly { tokens: number }[]): number {
  return items.reduce((total, item) => total + item.tokens, 0)
}
