import type { Skill } from "@pilot43/protocol"

export interface SkillRowProps {
  skill: Skill
  usageLabel: string
  onOpen: () => void
}
