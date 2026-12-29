import { parse } from "yaml"

import type { Skill, Workspace, WorkspaceSkillSelection } from "./entities"

/** Maximum length of {@link Skill.description}. */
export const skillDescriptionMaxLength = 1024

/** Maximum length of {@link Skill.instructions}. */
export const skillInstructionsMaxLength = 50_000

/** Maximum length of {@link Skill.name}. */
export const skillNameMaxLength = 64

/** Allowed shape of {@link Skill.name} (Agent Skills slug format). */
export const skillNamePattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

export const skillNameHelper = "Lowercase letters, numbers and hyphens"
export const skillNameFormatError = "Use lowercase letters, numbers and hyphens"
export const skillDuplicateNameError = "A skill with this name already exists"
export const skillDescriptionRequiredError =
  "Add a description so the model knows when to use it."
export const skillInstructionsRequiredError = "Add instructions for the model."
export const skillBuiltinReadonlyError = "Built-in skills cannot be changed"

/**
 * Built-in skills that ship with the extension. Hardcoded (never persisted),
 * listed in Settings → Skills and read-only for users.
 */
export const builtinSkills: Skill[] = [
  {
    builtin: true,
    description:
      "Helps you write a new skill from a chat. Use when asked to create or improve a skill.",
    id: "builtin-skill-creator",
    instructions: [
      "# Skill creator",
      "",
      "1. Ask what the skill should do and when to use it.",
      "2. Propose a name and description.",
      "3. Draft the instructions as short, numbered steps.",
      "4. Show the draft and ask for changes before saving.",
    ].join("\n"),
    name: "skill-creator",
  },
]

const defaultSelection: WorkspaceSkillSelection = {
  disabled: [],
  enableNewSkills: true,
  enabled: [],
}

/** Selection of a workspace with defaults filled in (a fresh copy). */
export function getWorkspaceSkillSelection(
  workspace: Pick<Workspace, "skills"> | undefined,
): WorkspaceSkillSelection {
  const selection = workspace?.skills

  if (!selection) {
    return { ...defaultSelection }
  }

  return {
    disabled: [...selection.disabled],
    enableNewSkills: selection.enableNewSkills,
    enabled: [...selection.enabled],
  }
}

/** Whether a skill is enabled under a normalized selection. */
export function isSkillEnabledInSelection(
  selection: WorkspaceSkillSelection,
  skillId: string,
): boolean {
  return (
    selection.enabled.includes(skillId) ||
    (selection.enableNewSkills && !selection.disabled.includes(skillId))
  )
}

/** Whether a skill is enabled in a workspace. */
export function isSkillEnabledInWorkspace(
  workspace: Pick<Workspace, "skills"> | undefined,
  skillId: string,
): boolean {
  return isSkillEnabledInSelection(
    getWorkspaceSkillSelection(workspace),
    skillId,
  )
}

/**
 * Switches one skill on or off, keeping `enabled` and `disabled` disjoint and
 * storing only exceptions to the `enableNewSkills` default.
 */
export function toggleSkillInSelection(
  selection: WorkspaceSkillSelection,
  skillId: string,
  enabled: boolean,
): WorkspaceSkillSelection {
  const current = getWorkspaceSkillSelection({ skills: selection })
  const withoutSkill = {
    ...current,
    disabled: current.disabled.filter((id) => id !== skillId),
    enabled: current.enabled.filter((id) => id !== skillId),
  }

  if (enabled === withoutSkill.enableNewSkills) {
    return withoutSkill
  }

  return enabled
    ? { ...withoutSkill, enabled: [...withoutSkill.enabled, skillId] }
    : { ...withoutSkill, disabled: [...withoutSkill.disabled, skillId] }
}

/** Switches every skill in `allIds` on or off (Enable all / Disable all). */
export function setAllSkillsInSelection(
  selection: WorkspaceSkillSelection,
  allIds: string[],
  enabled: boolean,
): WorkspaceSkillSelection {
  const { enableNewSkills } = getWorkspaceSkillSelection({
    skills: selection,
  })
  const isException = enabled !== enableNewSkills

  return {
    disabled: isException && !enabled ? [...allIds] : [],
    enableNewSkills,
    enabled: isException && enabled ? [...allIds] : [],
  }
}

/**
 * Changes whether skills added later are enabled by default, keeping every
 * skill in `allIds` (skills that exist right now) in its current on/off state.
 */
export function setEnableNewSkillsInSelection(
  selection: WorkspaceSkillSelection,
  enableNewSkills: boolean,
  allIds: string[],
): WorkspaceSkillSelection {
  const current = getWorkspaceSkillSelection({ skills: selection })

  if (enableNewSkills === current.enableNewSkills) {
    return current
  }

  return enableNewSkills
    ? {
        disabled: allIds.filter(
          (id) => !isSkillEnabledInSelection(current, id),
        ),
        enableNewSkills: true,
        enabled: [],
      }
    : {
        disabled: [],
        enableNewSkills: false,
        enabled: allIds.filter((id) => isSkillEnabledInSelection(current, id)),
      }
}

/** Removes a skill id from a selection (used when a skill is deleted). */
export function removeSkillFromSelection(
  selection: WorkspaceSkillSelection,
  skillId: string,
): WorkspaceSkillSelection {
  return {
    disabled: selection.disabled.filter((id) => id !== skillId),
    enableNewSkills: selection.enableNewSkills,
    enabled: selection.enabled.filter((id) => id !== skillId),
  }
}

/** Skills enabled in the given workspace, in their input order. */
export function filterSkillsForWorkspace(
  skills: readonly Skill[],
  workspace: Pick<Workspace, "skills"> | undefined,
): Skill[] {
  const selection = getWorkspaceSkillSelection(workspace)

  return skills.filter((skill) =>
    isSkillEnabledInSelection(selection, skill.id),
  )
}

/** Number of workspaces in which the skill is enabled. */
export function countWorkspacesUsingSkill(
  workspaces: readonly Pick<Workspace, "skills">[],
  skillId: string,
): number {
  return workspaces.filter((workspace) =>
    isSkillEnabledInWorkspace(workspace, skillId),
  ).length
}

export interface ParsedSkillMarkdown {
  description: string
  instructions: string
  name: string
}

export type ParseSkillMarkdownResult =
  { ok: false; reason: string } | { ok: true; value: ParsedSkillMarkdown }

export const skillImportFrontmatterErrorReason =
  "Add name and description to the front matter at the top of the file, then import again."

export const skillImportBodyErrorReason =
  "Add instructions to the body of the file below the front matter, then import again."

export const skillImportYamlErrorReason =
  "The front matter at the top of the file has invalid YAML. Fix it or check the file format, then import again."

/**
 * Parses a `SKILL.md` file: YAML front matter between `---` fences with
 * string `name` and `description` fields, followed by a Markdown body with the
 * instructions. Unknown front matter keys are ignored. Uses the pure-JS `yaml`
 * package so it works in both the side panel and platform-neutral packages.
 */
export function parseSkillMarkdown(markdown: string): ParseSkillMarkdownResult {
  const normalized = markdown.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n")
  const lines = normalized.split("\n")

  let firstIndex = 0
  while (firstIndex < lines.length && lines[firstIndex].trim() === "") {
    firstIndex += 1
  }

  if (lines[firstIndex]?.trim() !== "---") {
    return { ok: false, reason: skillImportFrontmatterErrorReason }
  }

  let closingIndex = -1
  for (let index = firstIndex + 1; index < lines.length; index += 1) {
    if (lines[index].trim() === "---") {
      closingIndex = index
      break
    }
  }

  if (closingIndex === -1) {
    return { ok: false, reason: skillImportFrontmatterErrorReason }
  }

  let parsed: unknown
  try {
    parsed = parse(lines.slice(firstIndex + 1, closingIndex).join("\n"))
  } catch {
    return { ok: false, reason: skillImportYamlErrorReason }
  }

  if (parsed === null) {
    return { ok: false, reason: skillImportFrontmatterErrorReason }
  }

  if (typeof parsed !== "object" || Array.isArray(parsed)) {
    return { ok: false, reason: skillImportYamlErrorReason }
  }

  const fields = parsed as Record<string, unknown>
  const name = typeof fields.name === "string" ? fields.name.trim() : ""
  const description =
    typeof fields.description === "string" ? fields.description.trim() : ""
  if (!name || !description) {
    return { ok: false, reason: skillImportFrontmatterErrorReason }
  }

  const body = lines
    .slice(closingIndex + 1)
    .join("\n")
    .trim()
  if (!body) {
    return { ok: false, reason: skillImportBodyErrorReason }
  }

  return {
    ok: true,
    value: { description, instructions: body, name },
  }
}
