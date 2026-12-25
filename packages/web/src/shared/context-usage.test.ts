import { describe, expect, it } from "vitest"

import {
  buildBarSegments,
  formatCompactTokens,
  getWindowUsageInfo,
} from "./context-usage"

describe("formatCompactTokens", () => {
  it("keeps one decimal for thousands and plain integers below 1000", () => {
    expect(formatCompactTokens(172_000)).toBe("172.0k")
    expect(formatCompactTokens(14_000)).toBe("14.0k")
    expect(formatCompactTokens(68_400)).toBe("68.4k")
    expect(formatCompactTokens(1_000)).toBe("1.0k")
    expect(formatCompactTokens(980)).toBe("980")
    expect(formatCompactTokens(0)).toBe("0")
    expect(formatCompactTokens(2_500_000)).toBe("2.5M")
  })
})

describe("getWindowUsageInfo", () => {
  it("handles normal, high, over-window and unknown states", () => {
    expect(getWindowUsageInfo(68_400, 200_000)).toMatchObject({
      denominator: 200_000,
      isHigh: false,
      isOverWindow: false,
      isWindowKnown: true,
      percentOfWindow: 34,
      thresholdPct: 80,
    })
    expect(getWindowUsageInfo(172_000, 200_000)).toMatchObject({
      isHigh: true,
      isOverWindow: false,
      percentOfWindow: 86,
    })
    expect(getWindowUsageInfo(214_000, 200_000)).toMatchObject({
      denominator: 214_000,
      isHigh: false,
      isOverWindow: true,
      overTokens: 14_000,
      percentOfWindow: 107,
    })
    expect(getWindowUsageInfo(68_400, null)).toMatchObject({
      isWindowKnown: false,
      percentOfWindow: null,
    })
  })
})

describe("buildBarSegments", () => {
  it("lays out non-zero segments along the denominator with 1px gaps handled by caller", () => {
    const segments = buildBarSegments(
      [
        { color: "#1", id: "a", tokens: 10 },
        { color: "#2", id: "b", tokens: 0 },
        { color: "#3", id: "c", tokens: 30 },
      ],
      100,
    )
    expect(segments).toHaveLength(2)
    expect(segments[0]).toMatchObject({
      id: "a",
      leftPercent: 0,
      widthPercent: 10,
    })
    expect(segments[1]).toMatchObject({
      id: "c",
      leftPercent: 10,
      widthPercent: 30,
    })
  })
})
