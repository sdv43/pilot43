import { PlusIcon, SearchIcon, SparklesIcon } from "lucide-react"
import { useState } from "react"
import { useNavigate } from "react-router"

import { useSkillGet } from "../../../../queries/skill"
import { useWorkspaceGet } from "../../../../queries/workspace"
import { paths } from "../../../../shared/routes"
import { Button } from "../../../components/Button"
import { Card } from "../../../components/Card"
import { SectionHeader } from "../../../components/SectionHeader"
import { SkillRow } from "./components/SkillRow"
import s from "./SkillsSettings.module.css"
import { filterSkills, getSkillUsageLabel } from "./utils"

/** `/settings/skills` — My skills (editable) and Built-in skills (read-only). */
export function SkillsSettings() {
  const navigate = useNavigate()
  const { data: skills = [] } = useSkillGet()
  const { data: workspaces = [] } = useWorkspaceGet()
  const [query, setQuery] = useState("")

  const userSkills = skills.filter((skill) => !skill.builtin)
  const builtin = skills.filter((skill) => skill.builtin)
  const visibleUserSkills = filterSkills(userSkills, query)
  const visibleBuiltin = filterSkills(builtin, query)
  const openNewSkill = () => void navigate(paths.settingsNew("skills"))

  return (
    <div className={s.skillsSettings}>
      <label className={s.search}>
        <SearchIcon aria-hidden="true" />
        <input
          aria-label="Search skills"
          className={s.searchInput}
          placeholder="Search skills"
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
      </label>

      <section aria-labelledby="settings-my-skills" className={s.section}>
        <SectionHeader
          action={
            <Button
              data-testid="new-skill"
              icon={<PlusIcon />}
              size="small"
              variant="ghost"
              onClick={openNewSkill}
            >
              Add skill
            </Button>
          }
          id="settings-my-skills"
          title={`My skills · ${userSkills.length}`}
        />
        {visibleUserSkills.length > 0 ? (
          <Card>
            {visibleUserSkills.map((skill) => (
              <SkillRow
                key={skill.id}
                skill={skill}
                usageLabel={getSkillUsageLabel(skill, workspaces)}
                onOpen={() =>
                  void navigate(paths.settingsItem("skills", skill.id))
                }
              />
            ))}
          </Card>
        ) : query.trim() ? (
          <p className={s.empty}>No skills match your search</p>
        ) : (
          <div className={s.emptyCard} data-testid="skills-empty-state">
            <span aria-hidden="true" className={s.emptyIcon}>
              <SparklesIcon />
            </span>
            <h4 className={s.emptyTitle}>No skills yet</h4>
            <p className={s.emptyText}>
              Teach the assistant a repeatable task. Write a skill or import a
              SKILL.md file.
            </p>
            <Button
              className={s.emptyAction}
              data-testid="empty-new-skill"
              icon={<PlusIcon />}
              size="small"
              onClick={openNewSkill}
            >
              Add skill
            </Button>
          </div>
        )}
      </section>

      {visibleBuiltin.length > 0 ? (
        <section
          aria-labelledby="settings-builtin-skills"
          className={s.section}
        >
          <SectionHeader
            id="settings-builtin-skills"
            title={`Built-in · ${builtin.length}`}
          />
          <Card>
            {visibleBuiltin.map((skill) => (
              <SkillRow
                key={skill.id}
                skill={skill}
                usageLabel={getSkillUsageLabel(skill, workspaces)}
                onOpen={() =>
                  void navigate(paths.settingsItem("skills", skill.id))
                }
              />
            ))}
          </Card>
        </section>
      ) : null}
    </div>
  )
}
