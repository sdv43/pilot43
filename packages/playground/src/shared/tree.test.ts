import { describe, expect, it } from "vitest"

import type { ScenarioDefinition } from "./types"

import { scenarios } from "./scenarios"
import {
  buildScenarioForest,
  buildTreeEntries,
  getAncestorIds,
  getDescendantIds,
  getRootScenario,
  groupBySubgroup,
  matchesScenarioQuery,
} from "./tree"

const make = (
  id: string,
  parent?: string,
  subgroup?: string,
  tags: string[] = [],
): ScenarioDefinition => ({
  id,
  title: `Title ${id}`,
  group: "chat",
  kind: "app",
  ...(parent ? { parent } : {}),
  ...(subgroup ? { subgroup } : {}),
  tags,
})

describe("scenario tree helpers", () => {
  it("builds forest roots and children preserving order and ignores cycles", () => {
    const list = [
      make("root-a"),
      make("child-1", "root-a", "Группа 1"),
      make("child-2", "root-a", "Группа 1"),
      make("root-b"),
      make("cycle-1", "cycle-2"),
      make("cycle-2", "cycle-1"),
    ]
    const forest = buildScenarioForest(list)
    const rootIds = forest.map((node) => node.scenario.id)
    expect(rootIds.slice(0, 2)).toEqual(["root-a", "root-b"])
    expect(rootIds).toHaveLength(3)
    expect(forest[0].children).toHaveLength(2)
    expect(forest[0].children[0].depth).toBe(1)
    const countAll = (nodes: typeof forest): number =>
      nodes.reduce((sum, n) => sum + 1 + countAll(n.children), 0)
    expect(countAll(forest)).toBe(list.length)
  })

  it("groups siblings by subgroup in encounter order", () => {
    const forest = buildScenarioForest([
      make("root"),
      make("a", "root", "B"),
      make("b", "root"),
      make("c", "root", "B"),
      make("d", "root", "A"),
    ])
    const entries = buildTreeEntries(forest[0].children, "root")
    expect(
      entries.map((e) => (e.kind === "group" ? e.label : e.node.scenario.id)),
    ).toEqual(["B", "b", "A"])
  })

  it("computes ancestors, root and descendants cycle-safely", () => {
    const list = [make("r"), make("m", "r"), make("l", "m")]
    expect(getAncestorIds(list, "l")).toEqual(["r", "m"])
    expect(getRootScenario(list, "l").id).toBe("r")
    expect(getDescendantIds(list, "r")).toEqual(["m", "l"])

    const cyclic = [make("a", "b"), make("b", "a")]
    expect(getDescendantIds(cyclic, "a")).toEqual(["b"])
  })

  it("matches multi-word queries across title, route and tags", () => {
    const item = {
      ...make("chat-failed", "chat-conversation", "Ошибки"),
      title: "Ошибка запуска (401)",
      tags: ["error"],
      route: "/w/w1/c/c1",
    }
    expect(matchesScenarioQuery(item, "401 ошибки")).toBe(true)
    expect(matchesScenarioQuery(item, "401 история")).toBe(false)
    expect(groupBySubgroup([item])[0].label).toBe("Ошибки")
  })

  it("organizes all existing playground scenarios under valid parent roots", () => {
    const ids = new Set(scenarios.map((s) => s.id))
    for (const s of scenarios) {
      if (s.parent) expect(ids.has(s.parent)).toBe(true)
    }
    const forest = buildScenarioForest(scenarios)
    expect(forest.length).toBeGreaterThan(5)
    expect(forest.length).toBeLessThan(20)
    const total = forest.reduce(
      (sum, root) =>
        sum + 1 + getDescendantIds(scenarios, root.scenario.id).length,
      0,
    )
    expect(total).toBe(scenarios.length)
  })
})
