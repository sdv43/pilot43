import { ChevronRightIcon } from "lucide-react"

import s from "./SkillRow.module.css"
import { type SkillRowProps } from "./types"

/** One skill in Settings → Skills: name, summary, workspace usage and chevron. */
export function SkillRow({ onOpen, skill, usageLabel }: SkillRowProps) {
  return (
    <button
      className={s.skillRow}
      data-testid="skill-row"
      type="button"
      onClick={onOpen}
    >
      <span className={s.text}>
        <span className={s.title}>{skill.name}</span>
        <span className={s.summary}>{skill.description}</span>
        <span className={s.usage}>{usageLabel}</span>
      </span>
      <ChevronRightIcon aria-hidden="true" className={s.chevron} />
    </button>
  )
}
