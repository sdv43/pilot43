import type { Skill } from "@pilot43/protocol"

import {
  skillDescriptionRequiredError,
  skillDuplicateNameError,
  skillInstructionsRequiredError,
  skillNameFormatError,
} from "@pilot43/protocol"
import { describe, expect, it } from "vitest"

import { hasSkillFormErrors, validateSkillDraft } from "./utils"

const existing: Skill = {
  builtin: false,
  description: "Existing",
  id: "s1",
  instructions: "steps",
  name: "release-notes",
}

const builtin: Skill = {
  builtin: true,
  description: "Built in",
  id: "builtin-1",
  instructions: "steps",
  name: "skill-creator",
}

describe("validateSkillDraft", () => {
  it("reports all three errors at once like the mock", () => {
    const errors = validateSkillDraft(
      { description: "", instructions: "", name: "Release Notes!" },
      [existing],
    )

    expect(errors).toEqual({
      description: skillDescriptionRequiredError,
      instructions: skillInstructionsRequiredError,
      name: skillNameFormatError,
    })
    expect(hasSkillFormErrors(errors)).toBe(true)
  })

  it("detects duplicate names among user and built-in skills, ignoring self", () => {
    expect(
      validateSkillDraft(
        { description: "d", instructions: "i", name: "release-notes" },
        [existing, builtin],
        "other-id",
      ).name,
    ).toBe(skillDuplicateNameError)

    expect(
      validateSkillDraft(
        { description: "d", instructions: "i", name: "skill-creator" },
        [existing, builtin],
      ).name,
    ).toBe(skillDuplicateNameError)

    const selfEdit = validateSkillDraft(
      { description: "d", instructions: "i", name: "release-notes" },
      [existing, builtin],
      "s1",
    )
    expect(hasSkillFormErrors(selfEdit)).toBe(false)
  })
})
