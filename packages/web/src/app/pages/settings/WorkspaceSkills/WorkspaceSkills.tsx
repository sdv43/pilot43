import type { Skill, WorkspaceSkillSelection } from "@pilot43/protocol"

import {
  isSkillEnabledInSelection,
  setAllSkillsInSelection,
  setEnableNewSkillsInSelection,
  toggleSkillInSelection,
} from "@pilot43/protocol"
import { SearchIcon } from "lucide-react"
import { useState } from "react"
import { useNavigate, useOutletContext } from "react-router"

import { useSkillGet } from "../../../../queries/skill"
import { paths } from "../../../../shared/routes"
import { Button } from "../../../components/Button"
import { Card } from "../../../components/Card"
import { Checkbox } from "../../../components/Checkbox"
import { SectionHeader } from "../../../components/SectionHeader"
import { SettingsSubpage } from "../../../components/SettingsSubpage"
import { Toggle } from "../../../components/Toggle"
import { filterSkills } from "../SkillsSettings/utils"
import { type WorkspaceEditContextValue } from "../WorkspaceEdit/types"
import s from "./WorkspaceSkills.module.css"

/** Subpage of Edit workspace (`skills` child route): per-workspace skill switches. */
export function WorkspaceSkills() {
  const navigate = useNavigate()
  const { draft, update, workspace } =
    useOutletContext<WorkspaceEditContextValue>()
  const backTo = paths.settingsWorkspace(workspace?.id)
  const { data: skills = [] } = useSkillGet()
  const [selection, setSelection] = useState<WorkspaceSkillSelection>(
    () => draft.skills,
  )
  const [query, setQuery] = useState("")

  const allIds = skills.map((skill) => skill.id)
  const onCount = skills.filter((skill) =>
    isSkillEnabledInSelection(selection, skill.id),
  ).length
  const allOn = skills.length > 0 && onCount === skills.length

  const userGroups: { skills: Skill[]; title: string }[] = [
    { skills: skills.filter((skill) => !skill.builtin), title: "My skills" },
    { skills: skills.filter((skill) => skill.builtin), title: "Built-in" },
  ]
  const visibleGroups = userGroups
    .map((group) => ({
      skills: filterSkills(group.skills, query),
      title: group.title,
    }))
    .filter((group) => group.skills.length > 0)

  return (
    <SettingsSubpage
      backTo={backTo}
      footer={
        <>
          <span className={s.spacer} />
          <Button variant="secondary" onClick={() => void navigate(backTo)}>
            Cancel
          </Button>
          <Button
            data-testid="workspace-skills-done"
            onClick={() => {
              update({ skills: selection })
              void navigate(backTo)
            }}
          >
            Done
          </Button>
        </>
      }
      title={`Skills · ${draft.name || "New workspace"}`}
    >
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

      <SectionHeader
        action={
          <Button
            data-testid="skills-enable-all"
            size="small"
            variant="ghost"
            onClick={() =>
              setSelection((current) =>
                setAllSkillsInSelection(current, allIds, !allOn),
              )
            }
          >
            {allOn ? "Disable all" : "Enable all"}
          </Button>
        }
        title={`${onCount} of ${skills.length} enabled`}
      />

      {visibleGroups.length > 0 ? (
        visibleGroups.map((group) => (
          <section
            key={group.title}
            aria-label={group.title}
            className={s.section}
          >
            <SectionHeader title={group.title} />
            <Card>
              {group.skills.map((skill) => (
                <label key={skill.id} className={s.skillRow}>
                  <Checkbox
                    aria-label={`Use ${skill.name} in this workspace`}
                    checked={isSkillEnabledInSelection(selection, skill.id)}
                    data-testid={`workspace-skill-${skill.name}`}
                    onChange={(event) =>
                      setSelection((current) =>
                        toggleSkillInSelection(
                          current,
                          skill.id,
                          event.target.checked,
                        ),
                      )
                    }
                  />
                  <span className={s.skillText}>
                    <span className={s.skillName}>{skill.name}</span>
                    <span className={s.skillDescription}>
                      {skill.description}
                    </span>
                  </span>
                </label>
              ))}
            </Card>
          </section>
        ))
      ) : (
        <p className={s.empty}>No skills match your search</p>
      )}

      <Card>
        <div className={s.enableNewRow}>
          <span className={s.enableNewText}>
            <span className={s.skillName}>Enable new skills</span>
            <span className={s.skillDescription}>
              Skills you add later are switched on here
            </span>
          </span>
          <Toggle
            aria-label="Enable new skills"
            checked={selection.enableNewSkills}
            data-testid="skills-enable-new"
            onChange={(event) =>
              setSelection((current) =>
                setEnableNewSkillsInSelection(
                  current,
                  event.target.checked,
                  allIds,
                ),
              )
            }
          />
        </div>
      </Card>
    </SettingsSubpage>
  )
}
