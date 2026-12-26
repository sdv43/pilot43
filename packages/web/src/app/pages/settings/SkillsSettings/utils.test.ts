import type { Skill, Workspace } from "@pilot43/protocol"

import { describe, expect, it } from "vitest"

import { filterSkills, getSkillUsageLabel } from "./utils"

const skills: Skill[] = [
  {
    builtin: false,
    description: "Turn merged PRs into release notes",
    id: "s1",
    instructions: "steps",
    name: "release-notes",
  },
  {
    builtin: false,
    description: "Review pull requests for bugs",
    id: "s2",
    instructions: "steps",
    name: "pr-review",
  },
]

function workspace(id: string, enabledIds?: string[]): Workspace {
  return {
    id,
    lastSelectedChatId: null,
    name: id,
    ...(enabledIds
      ? {
          skills: {
            disabled: [],
            enableNewSkills: false,
            enabled: enabledIds,
          },
        }
      : {}),
  }
}

describe("SkillsSettings utils", () => {
  it("filters by name or description case-insensitively", () => {
    expect(filterSkills(skills, "RELEASE")).toEqual([skills[0]])
    expect(filterSkills(skills, "pull requests")).toEqual([skills[1]])
    expect(filterSkills(skills, "  ")).toEqual(skills)
    expect(filterSkills(skills, "missing")).toEqual([])
  })

  it("formats workspace usage labels like the mock", () => {
    const workspaces = [
      workspace("w1"),
      workspace("w2"),
      workspace("w3"),
      workspace("w4"),
    ]

    expect(getSkillUsageLabel(skills[0], workspaces)).toBe(
      "On in all workspaces",
    )

    const partial = [
      workspace("w1", ["s1"]),
      workspace("w2", ["s1"]),
      workspace("w3", ["s1"]),
      workspace("w4", []),
    ]
    expect(getSkillUsageLabel(skills[0], partial)).toBe(
      "On in 3 of 4 workspaces",
    )

    const oneOfFour = [
      workspace("w1", ["s1"]),
      workspace("w2", []),
      workspace("w3", []),
      workspace("w4", []),
    ]
    expect(getSkillUsageLabel(skills[0], oneOfFour)).toBe(
      "On in 1 of 4 workspaces",
    )
    expect(getSkillUsageLabel(skills[0], [workspace("w1", [])])).toBe(
      "Not used",
    )
  })
})
