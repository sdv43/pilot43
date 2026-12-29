import type { ScenarioDefinition } from "../types"

import { chatScenarios } from "./chat"
import { scenarioHierarchy } from "./hierarchy"
import { reportScenarios } from "./report"
import { settingsScenarios } from "./settings"
import { skillsScenarios } from "./skills"
import { workspaceScenarios } from "./workspaces"

const rawScenarios: ScenarioDefinition[] = [
  ...chatScenarios,
  ...settingsScenarios,
  ...workspaceScenarios,
  ...skillsScenarios,
  ...reportScenarios,
]

export const scenarios: ScenarioDefinition[] = rawScenarios.map((scenario) => {
  const defaults = scenarioHierarchy[scenario.id]
  return {
    ...scenario,
    ...(scenario.parent === undefined && defaults
      ? { parent: defaults.parent }
      : {}),
    ...(scenario.subgroup === undefined && defaults
      ? { subgroup: defaults.subgroup }
      : {}),
  }
})

export function getScenario(id: string): ScenarioDefinition | undefined {
  return scenarios.find((scenario) => scenario.id === id)
}
