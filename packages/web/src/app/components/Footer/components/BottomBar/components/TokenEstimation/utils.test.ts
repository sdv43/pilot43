import { describe, expect, it } from "vitest"

import {
  formatEstimate,
  formatWindowUsedLabel,
  getContextUsage,
  getPopoverNotice,
  getUsedLabelTone,
} from "./utils"

describe("formatEstimate", () => {
  it("keeps sub-thousand values unchanged", () => {
    expect(formatEstimate(987, false)).toBe("987")
  })

  it("compacts exact thousands", () => {
    expect(formatEstimate(1000, false)).toBe("1k")
  })

  it("keeps one decimal place for non-round thousand values", () => {
    expect(formatEstimate(1499, false)).toBe("1.5k")
  })

  it("compacts millions", () => {
    expect(formatEstimate(1_047_576, false)).toBe("1M")
  })

  it("preserves the approximation prefix for compact values", () => {
    expect(formatEstimate(1500, true)).toBe("~1.5k")
  })
})

describe("getContextUsage", () => {
  it("is null without a known context window", () => {
    expect(getContextUsage(1000, undefined)).toBeNull()
  })

  it("turns high from 80%", () => {
    expect(getContextUsage(12_400, 200_000)).toEqual({
      isHigh: false,
      percent: 6,
    })
    expect(getContextUsage(171_000, 200_000)).toEqual({
      isHigh: true,
      percent: 86,
    })
  })
})

describe("context breakdown popover states", () => {
  it("formats labels for normal and unknown windows", () => {
    expect(formatWindowUsedLabel(34)).toBe("34% used")
    expect(formatWindowUsedLabel(107)).toBe("107% used")
    expect(formatWindowUsedLabel(null)).toBe("Window unknown")

    expect(getUsedLabelTone(68_400, 200_000)).toBe("normal")
    expect(getUsedLabelTone(172_000, 200_000)).toBe("warning")
    expect(getUsedLabelTone(214_000, 200_000)).toBe("over")
    expect(getUsedLabelTone(68_400, null)).toBe("muted")
  })

  it("returns the default compaction hint under the threshold", () => {
    expect(
      getPopoverNotice({
        compactionThreshold: 0.8,
        contextWindow: 200_000,
        isSummarising: false,
        totalTokens: 68_400,
      }),
    ).toEqual({
      kind: "hint",
      text: "Earlier messages are summarised at 80%",
    })
  })

  it("returns the unknown-window hint and disables auto-compaction hint without window", () => {
    expect(
      getPopoverNotice({
        compactionThreshold: 0.8,
        contextWindow: null,
        isSummarising: false,
        totalTokens: 68_400,
      }),
    ).toEqual({
      kind: "hint",
      text: "Set the window size to see how full it is and to enable auto-compaction.",
    })
  })

  it("returns warning notice above threshold before next request", () => {
    expect(
      getPopoverNotice({
        compactionThreshold: 0.8,
        contextWindow: 200_000,
        isSummarising: false,
        totalTokens: 172_000,
      }),
    ).toEqual({
      kind: "warning",
      text: "Above 80%. Earlier messages will be summarised before the next request.",
    })
  })

  it("prioritises active summarising notice over threshold warnings", () => {
    expect(
      getPopoverNotice({
        compactionThreshold: 0.8,
        contextWindow: 200_000,
        isSummarising: true,
        totalTokens: 172_000,
      }),
    ).toEqual({
      kind: "info",
      text: "Summarising earlier messages… Token counts will update when it finishes.",
    })
  })

  it("returns over-window notice with the excess size", () => {
    expect(
      getPopoverNotice({
        compactionThreshold: 0.8,
        contextWindow: 200_000,
        isSummarising: false,
        totalTokens: 214_000,
      }),
    ).toEqual({
      kind: "danger",
      text: "14.0k over the window. Remove attachments or start a new chat to send.",
    })
  })
})
