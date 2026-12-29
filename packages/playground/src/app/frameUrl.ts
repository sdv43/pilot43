import type { ThemeMode } from "../shared/types"

export function buildScenarioFrameUrl(
  scenarioId: string,
  options: { theme: ThemeMode; staticMode?: boolean },
): string {
  const params = new URLSearchParams({
    scenario: scenarioId,
    theme: options.theme,
  })
  if (options.staticMode) params.set("static", "1")
  return `/frame.html?${params.toString()}`
}

export function buildPrototypeFrameUrl(options: {
  protoId: string
  variantId: string
  stateId: string
  theme: ThemeMode
  staticMode?: boolean
}): string {
  const params = new URLSearchParams({
    proto: options.protoId,
    state: options.stateId,
    theme: options.theme,
    variant: options.variantId,
  })
  if (options.staticMode) params.set("static", "1")
  return `/frame.html?${params.toString()}`
}
