import type { Skill } from "@pilot43/protocol"

import {
  skillDescriptionMaxLength,
  skillDescriptionRequiredError,
  skillDuplicateNameError,
  skillInstructionsMaxLength,
  skillInstructionsRequiredError,
  skillNameFormatError,
  skillNameMaxLength,
  skillNamePattern,
} from "@pilot43/protocol"

import type { SkillDraftFields, SkillFormErrors } from "./types"

/** Client-side validation matching the Add/Edit skill form errors in Figma. */
export function validateSkillDraft(
  draft: SkillDraftFields,
  allSkills: Skill[],
  currentSkillId?: Skill["id"],
): SkillFormErrors {
  const name = draft.name.trim()
  const description = draft.description.trim()
  const instructions = draft.instructions.trim()

  const errors: SkillFormErrors = {}

  if (
    !name ||
    name.length > skillNameMaxLength ||
    !skillNamePattern.test(name)
  ) {
    errors.name = skillNameFormatError
  } else if (
    allSkills.some(
      (skill) => skill.name === name && skill.id !== currentSkillId,
    )
  ) {
    errors.name = skillDuplicateNameError
  }

  if (!description) {
    errors.description = skillDescriptionRequiredError
  } else if (description.length > skillDescriptionMaxLength) {
    errors.description = `Description must be at most ${skillDescriptionMaxLength} characters`
  }

  if (!instructions) {
    errors.instructions = skillInstructionsRequiredError
  } else if (instructions.length > skillInstructionsMaxLength) {
    errors.instructions = `Instructions must be at most ${skillInstructionsMaxLength} characters`
  }

  return errors
}

export function hasSkillFormErrors(errors: SkillFormErrors): boolean {
  return Boolean(errors.name || errors.description || errors.instructions)
}
