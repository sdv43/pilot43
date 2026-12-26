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

/**
 * Parses a `SKILL.md` file: YAML-like front matter between `---` fences with
 * string `name` and `description` fields, followed by a Markdown body with the
 * instructions. Unknown front matter keys are ignored. Pure string parsing so
 * it works both in the side panel and in platform-neutral packages.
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

  const fields = parseFrontmatterFields(
    lines.slice(firstIndex + 1, closingIndex),
  )
  if (!fields) {
    return { ok: false, reason: skillImportFrontmatterErrorReason }
  }

  const name = fields.get("name")?.trim() ?? ""
  const description = fields.get("description")?.trim() ?? ""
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

const frontmatterKeyPattern = /^([A-Za-z0-9_-]+):(?:[ \t]*(.*))?$/
const blockScalarPattern = /^([|>])([+-])?$/

/**
 * Minimal front matter reader for string values: plain scalars, single/double
 * quoted strings and block scalars (`|`, `|-`, `>`, `>-`). Indented nested maps
 * or lists under a key are ignored rather than misparsed as top-level fields.
 * Returns `undefined` when a line is not valid front matter syntax.
 */
function parseFrontmatterFields(
  lines: string[],
): Map<string, string> | undefined {
  const fields = new Map<string, string>()

  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index]
    if (line.trim() === "" || line.trimStart().startsWith("#")) {
      continue
    }

    // Indented lines outside a block scalar belong to a nested YAML structure
    // (e.g. `metadata:`); skip the indented block.
    if (line.startsWith(" ") || line.startsWith("\t")) {
      continue
    }

    const match = frontmatterKeyPattern.exec(line)
    if (!match) {
      return undefined
    }

    const [, key, rawValue = ""] = match
    const trimmed = rawValue.trim()
    const blockMatch = blockScalarPattern.exec(trimmed)

    if (blockMatch) {
      const blockLines: string[] = []
      while (index + 1 < lines.length) {
        const next = lines[index + 1]
        if (
          next.trim() !== "" &&
          !next.startsWith(" ") &&
          !next.startsWith("\t")
        ) {
          break
        }
        blockLines.push(next)
        index += 1
      }

      fields.set(key, foldBlockScalar(blockLines, blockMatch[1] === ">"))
      continue
    }

    const scalar = parseScalarValue(trimmed)
    if (scalar === undefined) {
      return undefined
    }
    fields.set(key, scalar)
  }

  return fields
}

function foldBlockScalar(lines: string[], folded: boolean): string {
  const nonEmptyIndents = lines
    .filter((line) => line.trim() !== "")
    .map((line) => line.length - line.trimStart().length)
  const indent = nonEmptyIndents.length ? Math.min(...nonEmptyIndents) : 0
  const dedented = lines.map((line) =>
    line.trim() === "" ? "" : line.slice(indent),
  )

  if (!folded) {
    return dedented.join("\n").trim()
  }

  let result = ""
  for (let index = 0; index < dedented.length; index += 1) {
    const line = dedented[index]
    if (line === "") {
      result += "\n"
    } else {
      if (result !== "" && !result.endsWith("\n")) {
        result += " "
      }
      result += line
    }
  }

  return result.trim()
}

function parseScalarValue(raw: string): string | undefined {
  if (raw.startsWith('"')) {
    if (!raw.endsWith('"') || raw.length < 2) {
      return undefined
    }
    return raw
      .slice(1, -1)
      .replace(/\\"/g, '"')
      .replace(/\\\\/g, "\\")
      .replace(/\\n/g, "\n")
  }

  if (raw.startsWith("'")) {
    if (!raw.endsWith("'") || raw.length < 2) {
      return undefined
    }
    return raw.slice(1, -1).replace(/''/g, "'")
  }

  const commentIndex = raw.search(/\s+#/)
  const value = commentIndex === -1 ? raw : raw.slice(0, commentIndex)

  return value.trim()
}
