import { Navigate, useParams } from "react-router"

import { useSkillGet } from "../../../../queries/skill"
import { paths } from "../../../../shared/routes"
import { BuiltinSkillView } from "./components/BuiltinSkillView"
import { SkillForm } from "./components/SkillForm"

/** `/settings/skills/new` and `/settings/skills/:skillId` (edit or read-only view). */
export function SkillEdit() {
  const { skillId } = useParams()
  const { data: skills } = useSkillGet()

  if (!skills) {
    return null
  }

  const skill = skillId ? skills.find((item) => item.id === skillId) : undefined

  if (skillId && !skill) {
    return <Navigate replace to={paths.settings("skills")} />
  }

  if (skill?.builtin) {
    return <BuiltinSkillView key={skill.id} skill={skill} />
  }

  return <SkillForm key={skill?.id ?? "new"} allSkills={skills} skill={skill} />
}
