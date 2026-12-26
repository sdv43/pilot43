import type { Skill, Workspace } from "@pilot43/protocol"

import { countWorkspacesUsingSkill } from "@pilot43/protocol"

export function filterSkills(skills: Skill[], query: string): Skill[] {
  const needle = query.trim().toLowerCase()
  if (!needle) {
    return skills
  }

  return skills.filter(
    (skill) =>
      skill.name.toLowerCase().includes(needle) ||
      skill.description.toLowerCase().includes(needle),
  )
}

/**
 * Secondary line under a skill row: `On in all workspaces`, `On in 3 of 4
 * workspaces` or `Not used`.
 */
export function getSkillUsageLabel(
  skill: Skill,
  workspaces: Workspace[],
): string {
  if (workspaces.length === 0) {
    return "Not used"
  }

  const usedCount = countWorkspacesUsingSkill(workspaces, skill.id)
  if (usedCount === 0) {
    return "Not used"
  }

  if (usedCount === workspaces.length) {
    return "On in all workspaces"
  }

  return `On in ${usedCount} of ${workspaces.length} workspaces`
}
