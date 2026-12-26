import type { Skill } from "@pilot43/protocol"

import {
  builtinSkills,
  getWorkspaceSkillSelection,
  removeSkillFromSelection,
  skillBuiltinReadonlyError,
  skillDescriptionMaxLength,
  skillDescriptionRequiredError,
  skillDuplicateNameError,
  skillInstructionsMaxLength,
  skillInstructionsRequiredError,
  skillNameFormatError,
  skillNameMaxLength,
  skillNamePattern,
} from "@pilot43/protocol"

import type { AgentContext } from "../context"

export async function handleSkillGet(ctx: AgentContext): Promise<Skill[]> {
  return [...(await ctx.store.getAllSkills()), ...builtinSkills]
}

export async function handleSkillCreate(
  ctx: AgentContext,
  input: Pick<Skill, "description" | "instructions" | "name">,
): Promise<Skill> {
  const normalized = normalizeAndValidate(input)
  await assertUniqueName(ctx, normalized.name)

  return await ctx.store.createSkill(normalized)
}

export async function handleSkillUpdate(
  ctx: AgentContext,
  skill: Skill,
): Promise<Skill> {
  assertNotBuiltinId(skill.id)
  const existing = await ctx.store.getSkillById(skill.id)
  if (existing?.builtin) {
    throw new Error(skillBuiltinReadonlyError)
  }

  const normalized = normalizeAndValidate(skill)
  await assertUniqueName(ctx, normalized.name, skill.id)

  return await ctx.store.updateSkill({
    ...skill,
    ...normalized,
    builtin: false,
  })
}

/**
 * Deletes a user skill and removes it from the explicit skill selections of
 * all workspaces. Chat histories are left untouched.
 */
export async function handleSkillDelete(
  ctx: AgentContext,
  id: Skill["id"],
): Promise<void> {
  assertNotBuiltinId(id)
  await ctx.store.deleteSkill(id)

  for (const workspace of await ctx.store.getAllWorkspaces()) {
    const selection = workspace.skills
    if (
      !selection ||
      (!selection.enabled.includes(id) && !selection.disabled.includes(id))
    ) {
      continue
    }

    await ctx.store.updateWorkspace({
      ...workspace,
      skills: removeSkillFromSelection(
        getWorkspaceSkillSelection(workspace),
        id,
      ),
    })
  }
}

function normalizeAndValidate(
  input: Pick<Skill, "description" | "instructions" | "name">,
): Pick<Skill, "description" | "instructions" | "name"> {
  const name = input.name.trim()
  const description = input.description.trim()
  const instructions = input.instructions.trim()

  if (
    !name ||
    name.length > skillNameMaxLength ||
    !skillNamePattern.test(name)
  ) {
    throw new Error(skillNameFormatError)
  }

  if (!description) {
    throw new Error(skillDescriptionRequiredError)
  }
  if (description.length > skillDescriptionMaxLength) {
    throw new Error(
      `Skill description must be at most ${skillDescriptionMaxLength} characters`,
    )
  }

  if (!instructions) {
    throw new Error(skillInstructionsRequiredError)
  }
  if (instructions.length > skillInstructionsMaxLength) {
    throw new Error(
      `Skill instructions must be at most ${skillInstructionsMaxLength} characters`,
    )
  }

  return { description, instructions, name }
}

async function assertUniqueName(
  ctx: AgentContext,
  name: string,
  excludeId?: Skill["id"],
): Promise<void> {
  const all = await handleSkillGet(ctx)
  if (all.some((skill) => skill.name === name && skill.id !== excludeId)) {
    throw new Error(skillDuplicateNameError)
  }
}

function assertNotBuiltinId(id: Skill["id"]): void {
  if (builtinSkills.some((skill) => skill.id === id)) {
    throw new Error(skillBuiltinReadonlyError)
  }
}
