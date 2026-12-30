import type { Skill } from "@pilot43/protocol"

import {
  builtinSkills,
  isSkillEnabledInWorkspace,
  skillBuiltinReadonlyError,
  skillDuplicateNameError,
  skillNameFormatError,
} from "@pilot43/protocol"
import { beforeEach, describe, expect, it, vi } from "vitest"

import type { AgentContext } from "../context"

import { createAgentStore, createMemoryStorage } from "../storage"
import {
  handleSkillCreate,
  handleSkillDelete,
  handleSkillGet,
  handleSkillUpdate,
} from "./skill-handlers"

let ctx: AgentContext

beforeEach(() => {
  ctx = {
    notifier: { notify: vi.fn() },
    store: createAgentStore(createMemoryStorage()),
    systemPrompt: () => "",
    toolset: { providers: [], tools: [] },
  }
})

const validInput = {
  description: "Turn PRs into release notes",
  instructions: "# Steps\n\n1. Collect PRs.",
  name: "release-notes",
}

const testBuiltin: Skill = {
  builtin: true,
  description: "Built-in test skill",
  id: "builtin-test",
  instructions: "# Built-in\n\n1. Do things.",
  name: "builtin-test",
}

describe("skill handlers", () => {
  it("lists user skills sorted by name", async () => {
    await handleSkillCreate(ctx, { ...validInput, name: "zeta-skill" })
    await handleSkillCreate(ctx, { ...validInput, name: "alpha-skill" })

    const all = await handleSkillGet(ctx)

    expect(all.map((skill) => skill.name)).toEqual([
      "alpha-skill",
      "zeta-skill",
    ])
    expect(all.filter((skill) => !skill.builtin)).toHaveLength(2)
  })

  it("creates and updates user skills with trimmed fields", async () => {
    const created = await handleSkillCreate(ctx, {
      description: `  ${validInput.description}  `,
      instructions: validInput.instructions,
      name: "  release-notes  ",
    })

    expect(created.name).toBe("release-notes")
    expect(created.description).toBe(validInput.description)
    expect(created.builtin).toBe(false)

    const updated = await handleSkillUpdate(ctx, {
      ...created,
      description: "Updated description",
      name: "renamed-skill",
    })

    expect(updated.name).toBe("renamed-skill")
    expect(updated.description).toBe("Updated description")
    expect((await ctx.store.getAllSkills())[0]?.name).toBe("renamed-skill")
  })

  it("rejects invalid formats, missing fields and length limits", async () => {
    for (const name of ["Release Notes!", "Upper", "-lead", "trail-", "a--b"]) {
      await expect(
        handleSkillCreate(ctx, { ...validInput, name }),
      ).rejects.toThrow(skillNameFormatError)
    }

    await expect(
      handleSkillCreate(ctx, {
        ...validInput,
        description: "x".repeat(1025),
      }),
    ).rejects.toThrow(/1024/)

    await expect(
      handleSkillCreate(ctx, { ...validInput, description: "  " }),
    ).rejects.toThrow(/description/i)

    await expect(
      handleSkillCreate(ctx, { ...validInput, instructions: "" }),
    ).rejects.toThrow(/instructions/i)
  })

  it("enforces unique names across user and built-in skills", async () => {
    const created = await handleSkillCreate(ctx, validInput)
    const other = await handleSkillCreate(ctx, {
      ...validInput,
      name: "other-skill",
    })

    await expect(handleSkillCreate(ctx, validInput)).rejects.toThrow(
      skillDuplicateNameError,
    )

    builtinSkills.push(testBuiltin)
    try {
      await expect(
        handleSkillCreate(ctx, {
          ...validInput,
          name: testBuiltin.name,
        }),
      ).rejects.toThrow(skillDuplicateNameError)
    } finally {
      builtinSkills.pop()
    }

    // Updating a skill without renaming it is allowed; renaming to another's name is not.
    await expect(
      handleSkillUpdate(ctx, { ...created, description: "Changed" }),
    ).resolves.toMatchObject({ description: "Changed" })
    await expect(
      handleSkillUpdate(ctx, { ...other, name: created.name }),
    ).rejects.toThrow(skillDuplicateNameError)
  })

  it("refuses to update or delete built-in skills", async () => {
    builtinSkills.push(testBuiltin)
    try {
      await expect(handleSkillUpdate(ctx, testBuiltin)).rejects.toThrow(
        skillBuiltinReadonlyError,
      )
      await expect(handleSkillDelete(ctx, testBuiltin.id)).rejects.toThrow(
        skillBuiltinReadonlyError,
      )
      await expect(
        handleSkillUpdate(ctx, { ...testBuiltin, id: "fake-id" }),
      ).rejects.toThrow()
    } finally {
      builtinSkills.pop()
    }
  })

  it("removes deleted skill ids from workspace selections only where stored", async () => {
    const skill = await handleSkillCreate(ctx, validInput)
    const w1 = await ctx.store.createWorkspace({
      name: "W1",
      skills: {
        disabled: [],
        enableNewSkills: false,
        enabled: [skill.id, "other-id"],
      },
    })
    const w2 = await ctx.store.createWorkspace({
      name: "W2",
      skills: { disabled: [skill.id], enableNewSkills: true, enabled: [] },
    })
    await ctx.store.createWorkspace({ name: "W3 (default)" })

    await handleSkillDelete(ctx, skill.id)

    const workspaces = await ctx.store.getAllWorkspaces()
    const byId = new Map(workspaces.map((w) => [w.id, w]))

    expect(byId.get(w1.id)?.skills).toEqual({
      disabled: [],
      enableNewSkills: false,
      enabled: ["other-id"],
    })
    expect(byId.get(w2.id)?.skills).toEqual({
      disabled: [],
      enableNewSkills: true,
      enabled: [],
    })
    expect(isSkillEnabledInWorkspace(byId.get(w1.id), skill.id)).toBe(false)
  })
})
