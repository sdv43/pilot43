import type { PrototypeDefinition } from "./types"

const modules = import.meta.glob<Record<string, unknown>>(
  "../prototypes/*/index.ts",
  { eager: true },
)

function isPrototype(value: unknown): value is PrototypeDefinition {
  if (typeof value !== "object" || value === null) return false
  if (!("id" in value) || typeof value.id !== "string") return false
  return "variants" in value && Array.isArray(value.variants)
}

export const prototypes: PrototypeDefinition[] = Object.values(modules)
  .map((module) => module.default ?? module.prototype)
  .filter(isPrototype)
  .sort((a, b) => a.title.localeCompare(b.title))

export function getPrototype(id: string): PrototypeDefinition | undefined {
  return prototypes.find((prototype) => prototype.id === id)
}
