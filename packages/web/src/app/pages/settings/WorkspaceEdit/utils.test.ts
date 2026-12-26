import type { McpServer, Skill, Workspace } from "@pilot43/protocol"

import { describe, expect, it } from "vitest"

import {
  countCustomToolPermissions,
  createWorkspaceDraft,
  getMcpSummary,
  getSkillSummary,
} from "./utils"

const skills: Skill[] = [
  "pr-review",
  "release-notes",
  "competitor-research",
  "meeting-notes",
  "skill-creator",
].map((name) => ({
  builtin: name === "skill-creator",
  description: name,
  id: name,
  instructions: "x",
  name,
}))

const servers = [
  { name: "github", type: "http", url: "https://github.example.com/mcp" },
  { name: "linear", type: "http", url: "https://linear.example.com/mcp" },
  { name: "figma", type: "http", url: "https://figma.example.com/mcp" },
  { name: "filesystem", type: "http", url: "https://fs.example.com/mcp" },
] satisfies McpServer[]

describe("workspace summary helpers", () => {
  it("defaults new workspaces to all skills enabled", () => {
    const draft = createWorkspaceDraft(undefined, servers)

    expect(draft.skills).toEqual({
      disabled: [],
      enableNewSkills: true,
      enabled: [],
    })
    expect(getSkillSummary(skills, draft.skills).status).toBe(
      "5 of 5 skills on",
    )
  })

  it("formats the skills summary like the mock", () => {
    const workspace: Workspace = {
      id: "w1",
      lastSelectedChatId: null,
      name: "Product Research",
      skills: {
        disabled: ["competitor-research", "meeting-notes"],
        enableNewSkills: true,
        enabled: [],
      },
    }
    const draft = createWorkspaceDraft(workspace, servers)

    expect(getSkillSummary(skills, draft.skills)).toEqual({
      detail: "pr-review, release-notes, skill-creator",
      status: "3 of 5 skills on",
    })

    expect(
      getSkillSummary(skills, {
        disabled: [],
        enableNewSkills: false,
        enabled: [],
      }),
    ).toEqual({ detail: "None enabled", status: "0 of 5 skills on" })
  })

  it("formats the MCP summary and counts custom permissions", () => {
    const workspace: Workspace = {
      id: "w1",
      lastSelectedChatId: null,
      mcpServers: ["github", "linear", "figma"],
      name: "Product Research",
      toolPermissions: {
        builtin: { level: "allow", tools: { fetch: "disabled" } },
        mcp: {
          github: {
            level: "ask",
            tools: { mcp__github__a: "allow", mcp__github__b: "allow" },
          },
        },
      },
    }
    const draft = createWorkspaceDraft(workspace, servers)

    expect(countCustomToolPermissions(draft.toolPermissions)).toBe(3)
    expect(getMcpSummary(servers, draft)).toEqual({
      detail: "Built-in tools · 3 custom permissions",
      status: "3 of 4 servers on",
    })
    expect(
      getMcpSummary(servers, createWorkspaceDraft(undefined, servers)),
    ).toEqual({
      detail: "Built-in tools · default permissions",
      status: "4 of 4 servers on",
    })
  })
})
