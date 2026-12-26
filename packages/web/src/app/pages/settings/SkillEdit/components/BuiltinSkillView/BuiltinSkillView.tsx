import { InfoIcon } from "lucide-react"

import { paths } from "../../../../../../shared/routes"
import { Field } from "../../../../../components/Field"
import { Input } from "../../../../../components/Input"
import { SettingsSubpage } from "../../../../../components/SettingsSubpage"
import { Textarea } from "../../../../../components/Textarea"
import s from "./BuiltinSkillView.module.css"
import { type BuiltinSkillViewProps } from "./types"

/** Read-only view of a built-in skill: no Save/Delete, only back navigation. */
export function BuiltinSkillView({ skill }: BuiltinSkillViewProps) {
  return (
    <SettingsSubpage backTo={paths.settings("skills")} title="Built-in skill">
      <div
        className={s.banner}
        data-testid="builtin-skill-banner"
        role="status"
      >
        <InfoIcon aria-hidden="true" className={s.bannerIcon} />
        <div className={s.bannerText}>
          <div className={s.bannerTitle}>Built-in skills can’t be edited</div>
          <div className={s.bannerDetail}>
            You can switch this skill off in each workspace.
          </div>
        </div>
      </div>

      <Field label="Name">
        {(control) => <Input {...control} readOnly value={skill.name} />}
      </Field>

      <Field label="Description">
        {(control) => (
          <Textarea
            {...control}
            readOnly
            className={s.description}
            value={skill.description}
          />
        )}
      </Field>

      <Field label="Instructions">
        {(control) => (
          <Textarea
            {...control}
            mono
            readOnly
            className={s.instructions}
            value={skill.instructions}
          />
        )}
      </Field>
    </SettingsSubpage>
  )
}
