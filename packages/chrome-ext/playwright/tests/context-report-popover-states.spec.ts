import type { Locator } from "@playwright/test"
import type { ContextReportSummary } from "@pilot43/protocol"

import { expect, test } from "../fixtures"
import { createModel, openBottomBar, setupFooterMocks } from "./footer/helpers"
import {
  buildCategories,
  makeReportSummary,
} from "./utils/context-report-fixtures"

function makeStateSummary(kind: string): ContextReportSummary {
  switch (kind) {
    case "unknown":
      return makeReportSummary({
        contextWindow: null,
        freeTokens: null,
        isHigh: false,
        percentOfWindow: null,
        windowUsedShare: null,
      })
    case "high":
      return makeReportSummary({
        categories: buildCategories(
          [78_400, 14_200, 42_000, 23_000, 8_000, 4_000, 2_400],
          8,
        ),
        freeTokens: 28_000,
        isHigh: true,
        percentOfWindow: 86,
        totalTokens: 172_000,
        windowUsedShare: 0.86,
      })
    case "summarising":
      return makeReportSummary({
        categories: buildCategories(
          [78_400, 14_200, 42_000, 23_000, 8_000, 4_000, 2_400],
          8,
        ),
        freeTokens: 28_000,
        isHigh: true,
        isSummarising: true,
        percentOfWindow: 86,
        totalTokens: 172_000,
        windowUsedShare: 0.86,
      })
    case "over":
      return makeReportSummary({
        categories: buildCategories(
          [104_400, 14_200, 46_000, 31_000, 10_000, 6_000, 2_400],
          10,
        ),
        freeTokens: 0,
        isHigh: true,
        percentOfWindow: 107,
        totalTokens: 214_000,
        windowUsedShare: 1.07,
      })
    default:
      return makeReportSummary()
  }
}

async function openPopover(
  sidepanelPage: Parameters<typeof setupFooterMocks>[0],
  summary: ContextReportSummary,
  contextWindow: number | undefined,
  viewportWidth = 400,
) {
  const { state } = setupFooterMocks(sidepanelPage)
  state.tokenEstimate = summary.totalTokens
  if (contextWindow) {
    state.modelProviderModels["provider-1"] = [
      createModel({ contextWindow }),
      createModel({ id: "provider-1::gpt-4o-mini", name: "gpt-4o-mini" }),
    ]
  }
  sidepanelPage.mocks.chatContextBreakdownGet = async () => summary

  const page = sidepanelPage.page
  await page.setViewportSize({ height: 800, width: viewportWidth })
  await openBottomBar(sidepanelPage)

  const trigger = page.getByTestId("token-estimation")
  await expect(trigger).toBeVisible({ timeout: 15_000 })
  if (contextWindow) {
    await expect(trigger).toContainText(`/ ${contextWindow / 1000}k`, {
      timeout: 15_000,
    })
  } else {
    await expect(trigger).toHaveText("~68.4k tokens", { timeout: 15_000 })
  }

  await trigger.click()
  const popover = page.getByTestId("context-breakdown-popover")
  await expect(popover).toBeVisible()
  await expect(page.getByTestId("context-breakdown-bar")).toBeVisible()
  await expect(
    page.getByTestId("context-breakdown-row-tool-results"),
  ).toBeVisible()

  return { page, popover, trigger }
}

async function expectBox(locator: Locator, width: number, height: number) {
  const box = await locator.boundingBox()
  expect(box).not.toBeNull()
  if (!box) return
  expect(
    Math.abs(box.width - width),
    `popover width ${box.width} should equal ${width}`,
  ).toBeLessThanOrEqual(1)
  expect(
    Math.abs(box.height - height),
    `popover height ${box.height} should equal ${height}`,
  ).toBeLessThanOrEqual(1)
}

test.describe("Context popover variants (Variant C mock)", () => {
  test("normal popover matches Figma 336x344 layout and token-only rows", async ({
    sidepanelPage,
  }) => {
    test.setTimeout(40_000)
    const { page, popover, trigger } = await openPopover(
      sidepanelPage,
      makeStateSummary("normal"),
      200_000,
    )

    await expect(popover).toHaveAttribute("data-state", "normal")
    await expect(popover).toContainText("68.4k")
    await expect(popover).toContainText("/ 200k window")
    await expect(popover).toContainText("34% used")
    await expect(popover).toContainText(
      "Earlier messages are summarised at 80%",
    )
    await expect(
      page.getByTestId("context-breakdown-bar-threshold"),
    ).toBeVisible()

    const rows = page.locator('[data-testid^="context-breakdown-row-"]')
    await expect(rows).toHaveCount(7)
    await expect(
      page.getByTestId("context-breakdown-row-tool-results"),
    ).toContainText("18.6k")
    await expect(
      page.getByTestId("context-breakdown-row-images"),
    ).toContainText("Images (6)")
    await expect(
      page.getByTestId("context-breakdown-row-images"),
    ).toContainText("6.0k")
    // Each row is dot + label + tokens (no micro bar and no % of used).
    await expect(
      page.getByTestId("context-breakdown-row-tool-results").locator("span"),
    ).toHaveCount(3)
    await expect(
      page.getByTestId("context-breakdown-row-tool-results"),
    ).not.toContainText("%")

    await expectBox(popover, 336, 344)
    const popBox = await popover.boundingBox()
    const triggerBox = await trigger.boundingBox()
    expect(
      popBox && triggerBox && popBox.y + popBox.height <= triggerBox.y + 1,
    ).toBe(true)
    expect(
      popBox && triggerBox
        ? Math.abs(popBox.x + popBox.width - (triggerBox.x + triggerBox.width))
        : 999,
    ).toBeLessThanOrEqual(2)

    await popover.screenshot({
      path: "test-results/figma-shots/popovers/normal.png",
    })
  })

  test("unknown window popover hides threshold and opens model settings from Set context window", async ({
    context,
    sidepanelPage,
  }) => {
    test.setTimeout(40_000)
    const { page, popover, trigger } = await openPopover(
      sidepanelPage,
      makeStateSummary("unknown"),
      undefined,
    )

    await expect(popover).toHaveAttribute("data-state", "unknown")
    await expect(trigger.locator("svg")).toHaveCount(0)
    await expect(popover).toContainText("Window unknown")
    await expect(popover).toContainText(
      "Set the window size to see how full it is and to enable auto-compaction.",
    )
    await expect(
      page.getByTestId("context-breakdown-bar-threshold"),
    ).toHaveCount(0)

    await expectBox(popover, 336, 396)
    await popover.screenshot({
      path: "test-results/figma-shots/popovers/unknown.png",
    })

    const setWindowBtn = page.getByTestId("context-breakdown-set-window")
    await expect(setWindowBtn).toBeVisible()
    const btnBox = await setWindowBtn.boundingBox()
    expect(btnBox && Math.abs(btnBox.width - 306)).toBeLessThanOrEqual(1)

    const [settingsPage] = await Promise.all([
      context.waitForEvent("page"),
      setWindowBtn.click(),
    ])
    await settingsPage.waitForLoadState("domcontentloaded")
    expect(settingsPage.url()).toContain(
      "sidepanel.html#/settings/providers/provider-1",
    )
    await settingsPage.close()
  })

  test("above-threshold popover shows amber used label, warning notice and threshold", async ({
    sidepanelPage,
  }) => {
    test.setTimeout(40_000)
    const { page, popover } = await openPopover(
      sidepanelPage,
      makeStateSummary("high"),
      200_000,
    )

    await expect(popover).toHaveAttribute("data-state", "high")
    await expect(popover).toContainText("172.0k")
    await expect(popover).toContainText("86% used")
    const usedColor = await popover
      .getByText("86% used")
      .evaluate((el) => getComputedStyle(el).color)
    expect(usedColor).toBe("rgb(180, 83, 9)")

    const notice = popover.locator('[data-kind="warning"]')
    await expect(notice).toHaveText(
      "Above 80%. Earlier messages will be summarised before the next request.",
    )
    expect(
      await notice.evaluate((el) => getComputedStyle(el).backgroundColor),
    ).toBe("rgb(254, 244, 228)")
    await expect(
      page.getByTestId("context-breakdown-bar-threshold"),
    ).toBeVisible()

    await expectBox(popover, 336, 376)
    await popover.screenshot({
      path: "test-results/figma-shots/popovers/high.png",
    })
  })

  test("summarising popover keeps last counts and shows blue progress notice", async ({
    sidepanelPage,
  }) => {
    test.setTimeout(40_000)
    const { page, popover } = await openPopover(
      sidepanelPage,
      makeStateSummary("summarising"),
      200_000,
    )

    await expect(popover).toHaveAttribute("data-state", "summarising")
    await expect(popover).toContainText("86% used")
    const notice = popover.locator('[data-kind="info"]')
    await expect(notice).toContainText("Summarising earlier messages…")
    await expect(notice).toContainText(
      "Token counts will update when it finishes.",
    )
    expect(
      await notice.evaluate((el) => getComputedStyle(el).backgroundColor),
    ).toBe("rgb(234, 241, 254)")
    await expect(
      page.getByTestId("context-breakdown-bar-threshold"),
    ).toBeVisible()

    await expectBox(popover, 336, 376)
    await popover.screenshot({
      path: "test-results/figma-shots/popovers/summarising.png",
    })
  })

  test("over-window popover shows red overflow notice and no threshold marker", async ({
    sidepanelPage,
  }) => {
    test.setTimeout(40_000)
    const { page, popover } = await openPopover(
      sidepanelPage,
      makeStateSummary("over"),
      200_000,
    )

    await expect(popover).toHaveAttribute("data-state", "over")
    await expect(popover).toContainText("214.0k")
    await expect(popover).toContainText("107% used")
    expect(
      await popover
        .getByText("107% used")
        .evaluate((el) => getComputedStyle(el).color),
    ).toBe("rgb(185, 28, 28)")
    const notice = popover.locator('[data-kind="danger"]')
    await expect(notice).toHaveText(
      "14.0k over the window. Remove attachments or start a new chat to send.",
    )
    expect(
      await notice.evaluate((el) => getComputedStyle(el).backgroundColor),
    ).toBe("rgb(253, 236, 236)")
    await expect(
      page.getByTestId("context-breakdown-bar-threshold"),
    ).toHaveCount(0)

    await expectBox(popover, 336, 376)
    await popover.screenshot({
      path: "test-results/figma-shots/popovers/over.png",
    })
  })

  test("320 px panel clamps popover to panel width minus 24 px margins", async ({
    sidepanelPage,
  }) => {
    test.setTimeout(40_000)
    const { page, popover } = await openPopover(
      sidepanelPage,
      makeStateSummary("normal"),
      200_000,
      320,
    )

    await expectBox(popover, 296, 344)
    const popBox = await popover.boundingBox()
    expect(popBox).not.toBeNull()
    if (popBox) {
      expect(popBox.x).toBeGreaterThanOrEqual(0)
      expect(popBox.x + popBox.width).toBeLessThanOrEqual(320)
      expect(
        Math.abs(popBox.x - 12),
        `expected ~12px side margin on 320px panel, got x=${popBox.x}`,
      ).toBeLessThanOrEqual(6)
    }

    for (const id of [
      "tool-results",
      "tools",
      "messages",
      "attachments",
      "images",
      "draft",
      "system",
    ]) {
      await expect(
        page.getByTestId(`context-breakdown-row-${id}`),
      ).toBeVisible()
    }

    await popover.screenshot({
      path: "test-results/figma-shots/popovers/narrow.png",
    })
  })
})
