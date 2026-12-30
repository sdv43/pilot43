import type { Skill } from "@pilot43/protocol"

import { builtinSkills } from "@pilot43/protocol"
import { beforeEach, describe, expect, it } from "vitest"

import {
  type AgentStore,
  createAgentStore,
  createMemoryStorage,
} from "../../storage"
import {
  executeLoadSkillTool,
  loadSkillTool,
  loadSkillToolName,
} from "./load-skill"

let store: AgentStore

beforeEach(() => {
  store = createAgentStore(createMemoryStorage())
})

async function createChatInWorkspace(workspaceId: string) {
  return await store.createChat(workspaceId, "Chat", { tools: [] })
}

describe("load_skill tool", () => {
  it("is a hidden tool named load_skill", () => {
    expect(loadSkillTool.definition.name).toBe(loadSkillToolName)
    expect(loadSkillTool.definition.hidden).toBe(true)
  })

  it("returns instructions of an enabled user skill in that workspace", async () => {
    const skill = await store.createSkill({
      description: "Release notes",
      instructions: "# Release notes\n\n1. Group changes.",
      name: "release-notes",
    })
    const workspace = await store.createWorkspace({
      name: "Work",
      skills: {
        disabled: [],
        enableNewSkills: false,
        enabled: [skill.id],
      },
    })
    const chat = await createChatInWorkspace(workspace.id)

    const result = await executeLoadSkillTool(
      { name: "release-notes" },
      chat.id,
      store,
    )

    expect(result).toEqual({
      description: "Release notes",
      instructions: "# Release notes\n\n1. Group changes.",
      name: "release-notes",
      ok: true,
    })
  })

  it("refuses skills disabled in the chat's workspace even if enabled elsewhere", async () => {
    const skill = await store.createSkill({
      description: "Release notes",
      instructions: "Secret instructions",
      name: "release-notes",
    })
    const w1 = await store.createWorkspace({ name: "On" })
    const w2 = await store.createWorkspace({
      name: "Off",
      skills: { disabled: [skill.id], enableNewSkills: true, enabled: [] },
    })
    const c1 = await createChatInWorkspace(w1.id)
    const c2 = await createChatInWorkspace(w2.id)

    expect(
      (await executeLoadSkillTool({ name: "release-notes" }, c1.id, store)).ok,
    ).toBe(true)
    const offResult = await executeLoadSkillTool(
      { name: "release-notes" },
      c2.id,
      store,
    )
    expect(offResult.ok).toBe(false)
    expect(JSON.stringify(offResult)).not.toContain("Secret instructions")
  })

  it("loads built-in skills and refuses unknown names or bad arguments", async () => {
    const workspace = await store.createWorkspace({ name: "Work" })
    const chat = await createChatInWorkspace(workspace.id)
    const builtin: Skill = {
      builtin: true,
      description: "Built-in test skill",
      id: "builtin-test",
      instructions: "# Built-in\n\n1. Do things.",
      name: "builtin-test",
    }

    builtinSkills.push(builtin)
    try {
      const builtinResult = await executeLoadSkillTool(
        { name: builtin.name },
        chat.id,
        store,
      )
      expect(builtinResult).toMatchObject({
        instructions: builtin.instructions,
        ok: true,
      })
    } finally {
      builtinSkills.pop()
    }

    const missing = await executeLoadSkillTool(
      { name: "does-not-exist" },
      chat.id,
      store,
    )
    expect(missing.ok).toBe(false)

    await expect(executeLoadSkillTool({}, chat.id, store)).rejects.toThrow(
      /`name`/,
    )
  })
})
