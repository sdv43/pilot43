import { describe, expect, it } from "vitest"

import type { ScenarioDefinition } from "../../shared/types"

import { layoutBranch, roundedPolyline } from "./layoutBranch"

const baseScenario: ScenarioDefinition = {
  id: "r",
  title: "Root",
  group: "chat",
  kind: "app",
}

describe("layoutBranch", () => {
  it("places root above centered columns without overlapping boxes", () => {
    const layout = layoutBranch([
      {
        label: "G1",
        items: [
          { ...baseScenario, id: "a", title: "A" },
          { ...baseScenario, id: "b", title: "B" },
        ],
      },
      { label: "G2", items: [{ ...baseScenario, id: "c", title: "C" }] },
    ])

    expect(layout.root.y).toBeLessThan(layout.columns[0].header.y)
    expect(layout.width).toBeGreaterThan(layout.root.w)
    const [c1, c2] = layout.columns
    expect(c1.header.x + c1.header.w).toBeLessThanOrEqual(c2.header.x)
    expect(layout.columns[0].items[0].box.y).toBeLessThan(
      layout.columns[0].items[1].box.y,
    )
    expect(layout.solidPaths.length).toBeGreaterThan(0)
  })

  it("handles empty branch with root action box", () => {
    const layout = layoutBranch([])
    expect(layout.columns).toHaveLength(0)
    expect(layout.dashedPaths.length).toBeGreaterThan(0)
    expect(layout.height).toBeGreaterThan(layout.rootAction.y)
  })

  it("rounds polyline corners with quadratic segments", () => {
    const d = roundedPolyline([
      [0, 0],
      [0, 100],
      [100, 100],
    ])
    expect(d.startsWith("M 0 0")).toBe(true)
    expect(d).toContain("Q 0 100")
    expect(d.endsWith("L 100 100")).toBe(true)
  })
})
