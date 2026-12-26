import type { Chat } from "@pilot43/protocol"

import { builtinSkills, isSkillEnabledInWorkspace } from "@pilot43/protocol"

import type { AgentStore } from "../../storage"
import type { Tool } from "../types"

import { requireStringArg } from "./shared"

export const loadSkillToolName = "load_skill"

/**
 * Loads the full Markdown instructions of a skill enabled in the chat's
 * workspace. Disabled or unknown skills are refused so a model guessing a
 * name cannot read a skill the workspace switched off.
 */
export async function executeLoadSkillTool(
  args: Record<string, unknown>,
  chatId: Chat["id"],
  store: AgentStore,
): Promise<Record<string, unknown>> {
  const name = requireStringArg(args, "name").trim()
  const chat = await store.getChatById(chatId)
  if (!chat) {
    return { error: "Chat not found.", ok: false }
  }

  const workspace = await store.getWorkspaceById(chat.workspaceId)
  const allSkills = [...builtinSkills, ...(await store.getAllSkills())]
  const skill = allSkills.find((item) => item.name === name)

  if (!skill || !isSkillEnabledInWorkspace(workspace, skill.id)) {
    return {
      error: `Skill "${name}" is not enabled in this workspace.`,
      ok: false,
    }
  }

  return {
    description: skill.description,
    instructions: skill.instructions,
    name: skill.name,
    ok: true,
  }
}

/**
 * Hidden built-in tool behind progressive skill disclosure: the system prompt
 * only lists enabled skill names and descriptions, and the model calls this
 * tool to read the instructions of the one it wants to apply.
 */
export const loadSkillTool: Tool = {
  definition: {
    description:
      "Load the full instructions of one of the skills listed in <available_skills>. Call this before following a skill and pass its exact `name` from the list. Only skills enabled in this workspace can be loaded.",
    hidden: true,
    id: loadSkillToolName,
    name: loadSkillToolName,
    shortDescription: "Load a skill's full instructions by name.",
  },
  execute: (args, { chatId, store }) =>
    executeLoadSkillTool(args, chatId, store),
  inputSchema: {
    additionalProperties: false,
    properties: {
      name: {
        description: "Exact `name` of the skill from <available_skills>.",
        type: "string",
      },
    },
    required: ["name"],
    type: "object",
  },
}
