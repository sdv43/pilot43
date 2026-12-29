import { describe, expect, it } from "vitest"

import type { Skill } from "./entities"

import {
  builtinSkills,
  countWorkspacesUsingSkill,
  filterSkillsForWorkspace,
  getWorkspaceSkillSelection,
  isSkillEnabledInWorkspace,
  parseSkillMarkdown,
  setAllSkillsInSelection,
  setEnableNewSkillsInSelection,
  skillDescriptionMaxLength,
  skillImportBodyErrorReason,
  skillImportFrontmatterErrorReason,
  skillImportYamlErrorReason,
  skillNamePattern,
  toggleSkillInSelection,
} from "./skills"

describe("workspace skill selection", () => {
  const allIds = ["s1", "s2", "s3"]

  it("enables every skill by default and respects enableNewSkills", () => {
    expect(isSkillEnabledInWorkspace(undefined, "s1")).toBe(true)
    expect(
      isSkillEnabledInWorkspace(
        { skills: { disabled: ["s2"], enableNewSkills: true, enabled: [] } },
        "s1",
      ),
    ).toBe(true)
    expect(
      isSkillEnabledInWorkspace(
        { skills: { disabled: ["s2"], enableNewSkills: true, enabled: [] } },
        "s2",
      ),
    ).toBe(false)
    expect(
      isSkillEnabledInWorkspace(
        { skills: { disabled: [], enableNewSkills: false, enabled: ["s3"] } },
        "s3",
      ),
    ).toBe(true)
    expect(
      isSkillEnabledInWorkspace(
        { skills: { disabled: [], enableNewSkills: false, enabled: ["s3"] } },
        "s1",
      ),
    ).toBe(false)
  })

  it("toggles skills without overlapping enabled and disabled lists", () => {
    let selection = getWorkspaceSkillSelection(undefined)

    selection = toggleSkillInSelection(selection, "s2", false)
    expect(selection).toEqual({
      disabled: ["s2"],
      enableNewSkills: true,
      enabled: [],
    })
    expect(isSkillEnabledInWorkspace({ skills: selection }, "s2")).toBe(false)
    expect(isSkillEnabledInWorkspace({ skills: selection }, "new-skill")).toBe(
      true,
    )

    selection = toggleSkillInSelection(selection, "s2", true)
    expect(selection.disabled).toEqual([])

    selection = setEnableNewSkillsInSelection(selection, false, allIds)
    selection = toggleSkillInSelection(selection, "s1", true)
    expect(selection).toEqual({
      disabled: [],
      enableNewSkills: false,
      enabled: ["s2", "s3", "s1"],
    })
    selection = toggleSkillInSelection(selection, "s1", false)
    expect(selection.enabled).toEqual(["s2", "s3"])
  })

  it("keeps current skills unchanged when switching enableNewSkills", () => {
    const initial = {
      disabled: ["s2"],
      enableNewSkills: true,
      enabled: [],
    }
    const allIds = ["s1", "s2", "s3", "s4"]
    const offByDefault = setEnableNewSkillsInSelection(initial, false, allIds)

    expect(offByDefault.enableNewSkills).toBe(false)
    for (const id of allIds) {
      expect(isSkillEnabledInWorkspace({ skills: offByDefault }, id)).toBe(
        id !== "s2",
      )
    }

    const onByDefault = setEnableNewSkillsInSelection(
      offByDefault,
      true,
      allIds,
    )
    for (const id of allIds) {
      expect(isSkillEnabledInWorkspace({ skills: onByDefault }, id)).toBe(
        id !== "s2",
      )
    }
  })

  it("enables and disables all current skills", () => {
    const base = {
      disabled: ["s1"],
      enableNewSkills: true,
      enabled: [],
    }

    expect(setAllSkillsInSelection(base, allIds, true)).toEqual({
      disabled: [],
      enableNewSkills: true,
      enabled: [],
    })

    const allOff = setAllSkillsInSelection(base, allIds, false)
    for (const id of allIds) {
      expect(isSkillEnabledInWorkspace({ skills: allOff }, id)).toBe(false)
    }
  })

  it("filters skills and counts workspace usage", () => {
    const skills = [
      {
        builtin: false,
        description: "a",
        id: "s1",
        instructions: "x",
        name: "a",
      },
      {
        builtin: true,
        description: "b",
        id: "s2",
        instructions: "y",
        name: "b",
      },
    ] satisfies Skill[]
    const workspaces = [
      {},
      {
        skills: { disabled: ["s1"], enableNewSkills: true, enabled: [] },
      },
      { skills: { disabled: [], enableNewSkills: false, enabled: ["s1"] } },
    ]

    expect(filterSkillsForWorkspace(skills, workspaces[1])).toEqual([skills[1]])
    expect(filterSkillsForWorkspace(skills, workspaces[2])).toEqual([skills[0]])
    expect(countWorkspacesUsingSkill(workspaces, "s1")).toBe(2)
    expect(countWorkspacesUsingSkill(workspaces, "s2")).toBe(2)
  })

  it("ships a read-only built-in skill-creator skill with a valid slug", () => {
    expect(builtinSkills.length).toBeGreaterThan(0)
    for (const skill of builtinSkills) {
      expect(skill.builtin).toBe(true)
      expect(skillNamePattern.test(skill.name)).toBe(true)
      expect(skill.description.length).toBeLessThanOrEqual(
        skillDescriptionMaxLength,
      )
      expect(skill.instructions.length).toBeGreaterThan(0)
    }
  })
})

describe("parseSkillMarkdown", () => {
  it("parses plain front matter and markdown body", () => {
    const result = parseSkillMarkdown(
      "---\nname: release-notes\ndescription: Turn PRs into notes\n---\n\n# Steps\n\n1. Collect PRs.\n",
    )

    expect(result).toEqual({
      ok: true,
      value: {
        description: "Turn PRs into notes",
        instructions: "# Steps\n\n1. Collect PRs.",
        name: "release-notes",
      },
    })
  })

  it("handles BOM, CRLF, quotes, comments, block scalars and unknown keys", () => {
    const file = [
      "\uFEFF---",
      "license: MIT",
      'name: "release-notes"',
      "description: >-",
      "  Turn merged PRs into release notes.",
      "  Use when asked for a changelog: summary.",
      "metadata:",
      "  author: someone",
      "---",
      "",
      "1. Do the thing",
      "2. Verify",
    ].join("\r\n")

    expect(parseSkillMarkdown(file)).toEqual({
      ok: true,
      value: {
        description:
          "Turn merged PRs into release notes. Use when asked for a changelog: summary.",
        instructions: "1. Do the thing\n2. Verify",
        name: "release-notes",
      },
    })
  })

  it("strips trailing comments on unquoted values and handles single quotes", () => {
    const file = [
      "---",
      "name: my-skill # slug",
      "description: 'It''s useful: really'",
      "---",
      "Body",
    ].join("\n")

    expect(parseSkillMarkdown(file)).toEqual({
      ok: true,
      value: {
        description: "It's useful: really",
        instructions: "Body",
        name: "my-skill",
      },
    })
  })

  it("rejects files without front matter, name or description", () => {
    for (const content of [
      "# Just markdown",
      "---\n---\nBody",
      "---\nname: ok\n---\nBody",
      "---\nname: ok\ndescription: ''\n---\nBody",
      "---\nname: ok\ndescription: desc\nBody without closing fence",
      "---\nname: 123\ndescription: desc\n---\nBody",
    ]) {
      expect(parseSkillMarkdown(content)).toEqual({
        ok: false,
        reason: skillImportFrontmatterErrorReason,
      })
    }
  })

  it("folds plain and quoted multiline descriptions", () => {
    for (const line of [
      "description: First line\n  second line",
      'description: "First line\n  second line"',
    ]) {
      expect(
        parseSkillMarkdown(`---\nname: my-skill\n${line}\n---\nBody`),
      ).toEqual({
        ok: true,
        value: {
          description: "First line second line",
          instructions: "Body",
          name: "my-skill",
        },
      })
    }
  })

  it("handles block scalars including explicit indentation indicators", () => {
    const cases: [string, string][] = [
      [
        "description: |\n  First line\n  second line",
        "First line\nsecond line",
      ],
      ["description: >\n  First line\n  second line", "First line second line"],
      [
        "description: >-\n  First line\n  second line",
        "First line second line",
      ],
      [
        "description: |2\n  First line\n  second line",
        "First line\nsecond line",
      ],
    ]

    for (const [block, expected] of cases) {
      expect(
        parseSkillMarkdown(`---\nname: my-skill\n${block}\n---\nBody`),
      ).toMatchObject({ ok: true, value: { description: expected } })
    }
  })

  it("accepts unindented lists and nested mappings under unknown keys", () => {
    const result = parseSkillMarkdown(
      "---\nname: my-skill\ndescription: Desc\ntags:\n- a\n- b\nmetadata:\n  nested:\n    key: value\n  flags:\n    - true\n---\nBody",
    )

    expect(result).toEqual({
      ok: true,
      value: { description: "Desc", instructions: "Body", name: "my-skill" },
    })
  })

  it("rejects invalid YAML or non-mapping front matter with the YAML reason", () => {
    for (const content of [
      "---\nname: [broken\ndescription: 'unclosed\n---\nBody",
      '---\nname: "unclosed\ndescription: x\n---\nBody',
      "---\nname: a\n b: c\ndescription: d\n---\nBody",
      "---\n- item1\n- item2\n---\nBody",
      "---\njust a scalar\n---\nBody",
    ]) {
      expect(parseSkillMarkdown(content)).toEqual({
        ok: false,
        reason: skillImportYamlErrorReason,
      })
    }
  })

  it("rejects files with an empty instructions body", () => {
    expect(
      parseSkillMarkdown("---\nname: ok\ndescription: desc\n---\n\n"),
    ).toEqual({ ok: false, reason: skillImportBodyErrorReason })
  })
})
