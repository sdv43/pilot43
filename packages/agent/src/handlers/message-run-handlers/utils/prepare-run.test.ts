import type { Skill } from "@pilot43/protocol"

import { describe, expect, it } from "vitest"

import {
  buildSkillsCatalogText,
  buildSystemPrompt,
  buildSystemPromptParts,
} from "./prepare-run"

function skill(name: string, description: string): Skill {
  return { builtin: false, description, id: name, instructions: "x", name }
}

describe("skills system prompt block", () => {
  it("returns empty text for no skills and escapes XML in skills", () => {
    expect(buildSkillsCatalogText([])).toBe("")

    const text = buildSkillsCatalogText([
      skill("release-notes", 'Notes & <tags> "quoted"\n  second line'),
    ])

    expect(text).toContain('<skill name="release-notes">')
    expect(text).toContain(
      "Notes &amp; &lt;tags&gt; &quot;quoted&quot; second line",
    )
    expect(text).not.toContain("<tags>")
    expect(text).toContain("load_skill")
  })

  it("places the skills block between tool and workspace blocks and joins losslessly", () => {
    const catalog = buildSkillsCatalogText([skill("a-skill", "Do things")])
    const parts = buildSystemPromptParts(
      "Base",
      "Workspace prompt",
      [{ source: "mcp__github", text: "GitHub instructions" }],
      catalog,
    )

    expect(parts.map((part) => part.kind)).toEqual([
      "base",
      "tool",
      "skills",
      "workspace",
    ])
    expect(parts.map((part) => part.rawText).join("")).toBe(
      buildSystemPrompt(
        "Base",
        "Workspace prompt",
        [{ source: "mcp__github", text: "GitHub instructions" }],
        catalog,
      ),
    )
    expect(parts[2]).toMatchObject({
      id: "skills",
      wrapperClose: "</available_skills>",
      wrapperOpen: "<available_skills>",
    })
  })

  it("omits the skills block when the catalog is empty", () => {
    const parts = buildSystemPromptParts("Base", undefined, [], "")

    expect(parts.map((part) => part.kind)).toEqual(["base"])
    expect(buildSystemPrompt("Base", undefined, [], "")).toBe("Base")
  })
})
