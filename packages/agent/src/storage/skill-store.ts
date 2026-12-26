import type { Skill } from "@pilot43/protocol"

import type { AgentStorage } from "./types"

export function createSkillStore(storage: AgentStorage) {
  return {
    /**
     * Returns user skills ordered by name. Built-in skills live in code (see
     * `builtinSkills`) and are never persisted.
     */
    getAllSkills: async (): Promise<Skill[]> => {
      const all = await storage.skills.getAll()

      return all.sort((a, b) => a.name.localeCompare(b.name))
    },

    getSkillById: (id: Skill["id"]): Promise<Skill | undefined> => {
      return storage.skills.getById(id)
    },

    createSkill: async (
      skill: Pick<Skill, "description" | "instructions" | "name">,
    ): Promise<Skill> => {
      const newSkill: Skill = {
        builtin: false,
        description: skill.description,
        id: crypto.randomUUID(),
        instructions: skill.instructions,
        name: skill.name,
      }

      await storage.skills.put(newSkill)
      return newSkill
    },

    updateSkill: async (skill: Skill): Promise<Skill> => {
      await storage.skills.put(skill)
      return skill
    },

    deleteSkill: async (id: Skill["id"]): Promise<void> => {
      await storage.skills.delete(id)
    },
  }
}
