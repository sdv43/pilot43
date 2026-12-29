import type { ScenarioGroup, ScenarioGroupId } from "../types"

export const scenarioGroups: ScenarioGroup[] = [
  { id: "chat", label: "Чат и история" },
  { id: "settings", label: "Настройки" },
  { id: "workspaces", label: "Воркспейсы" },
  { id: "skills", label: "Скиллы" },
  { id: "report", label: "Context Report" },
]

export function groupLabel(id: ScenarioGroupId): string {
  return scenarioGroups.find((group) => group.id === id)?.label ?? id
}
