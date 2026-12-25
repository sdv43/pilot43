import type { BrowserContext, Locator, Page } from "@playwright/test"
import type {
  Chat,
  ContextReportSectionKey,
  ContextReportSectionMap,
  ContextReportSummary,
} from "@pilot43/protocol"
import { readFileSync } from "node:fs"

import { expect, test } from "../fixtures"
import {
  buildCategories,
  makeFixtureChat,
  makeReportSections,
  makeReportSummary,
} from "./utils/context-report-fixtures"

interface ReportMockControl {
  summary: ContextReportSummary
  sections: ContextReportSectionMap
  chats: Chat[]
  failSummaryWith: null | string
  pendingSummary: boolean
}

function createControl(
  overrides?: Partial<ReportMockControl>,
): ReportMockControl {
  return {
    chats: [makeFixtureChat()],
    failSummaryWith: null,
    pendingSummary: false,
    sections: makeReportSections(),
    summary: makeReportSummary(),
    ...overrides,
  }
}

function invokeMock(
  control: ReportMockControl,
  method: string,
  args: unknown[],
): unknown {
  if (method === "chatContextBreakdownGet") {
    if (control.pendingSummary) {
      return new Promise(() => {})
    }
    if (control.failSummaryWith) {
      throw new Error(control.failSummaryWith)
    }
    return control.summary
  }
  if (method === "chatContextSectionGet") {
    const section = args[1] as ContextReportSectionKey
    return control.sections[section]
  }
  if (method === "chatGetByWorkspace") {
    return control.chats
  }
  return undefined
}

async function attachReportMock(
  page: Page,
  control: ReportMockControl,
): Promise<void> {
  await page.exposeBinding(
    "__reportRpc",
    (_source, method: string, args: unknown[]) =>
      invokeMock(control, method, args),
  )
  await page.addInitScript(() => {
    const globalObj = globalThis as typeof globalThis & {
      __apiClient?: unknown
      __reportRpc?: (method: string, args: unknown[]) => Promise<unknown>
    }
    const client = new Proxy(
      {},
      {
        get(_target, prop) {
          if (typeof prop !== "string") {
            return undefined
          }
          if (prop === "subscribe") {
            return () => () => {}
          }
          return (...args: unknown[]) => globalObj.__reportRpc?.(prop, args)
        },
      },
    )
    globalObj.__apiClient = client
  })
}

function reportUrl(
  extensionId: string,
  section = "overview",
  extra: Record<string, string | undefined> = {},
): string {
  const params = new URLSearchParams({
    chatId: "chat-1",
    workspaceId: "ws-1",
    model: "Claude Opus 5.5",
    providerId: "provider-1",
    contextWindow: "200000",
    section,
  })
  for (const [key, value] of Object.entries(extra)) {
    if (value === undefined) {
      params.delete(key)
    } else {
      params.set(key, value)
    }
  }
  return `chrome-extension://${extensionId}/context-report.html?${params.toString()}`
}

async function openMockReport(
  context: BrowserContext,
  extensionId: string,
  control: ReportMockControl,
  section = "overview",
  viewport: { height: number; width: number } = {
    height: 665,
    width: 1198,
  },
  extraParams?: Record<string, string | undefined>,
): Promise<Page> {
  const page = await context.newPage()
  await attachReportMock(page, control)
  await page.setViewportSize(viewport)
  await page.goto(reportUrl(extensionId, section, extraParams))
  await page.waitForLoadState("domcontentloaded")
  return page
}

async function boxOf(locator: Locator) {
  const box = await locator.boundingBox()
  expect(box, "element should have a bounding box").not.toBeNull()
  if (!box) {
    throw new Error("Missing bounding box")
  }
  return box
}

function expectNear(
  actual: number,
  expected: number,
  tolerance = 1.5,
  label?: string,
) {
  expect(
    Math.abs(actual - expected),
    `${label ?? "value"}: got ${actual.toFixed(2)}, expected ${expected} ±${tolerance}`,
  ).toBeLessThanOrEqual(tolerance)
}

async function shot(page: Page, name: string) {
  await page.evaluate(() => {
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur()
    }
  })
  await page.evaluate(() => document.fonts.ready)
  await page.screenshot({
    path: `test-results/figma-shots/reports/${name}.png`,
  })
}

test.describe("Context report screens & states (Figma 140:8362 + Variant C)", () => {
  test("01 overview, 00 raw system, 02 by source, 03 & 09 source views match layout geometry", async ({
    context,
    extensionId,
  }) => {
    test.setTimeout(60_000)
    await context.grantPermissions(["clipboard-read", "clipboard-write"])
    const control = createControl()
    const page = await openMockReport(context, extensionId, control, "overview")

    // 01 · Overview — top bar 65, sidebar 250, main 948; Figma Y positions.
    await expect(page.getByTestId("overview-window-card")).toBeVisible({
      timeout: 15_000,
    })
    await expect(page.getByTestId("context-report-header")).toBeVisible()
    await expect(page.getByText(/Snapshot from \d{2}:\d{2}/)).toBeVisible()

    const headerBox = await boxOf(page.getByTestId("context-report-header"))
    const sideBox = await boxOf(page.locator("aside"))
    const mainBox = await boxOf(page.getByRole("main"))
    expectNear(headerBox.x, 0)
    expectNear(headerBox.y, 0)
    expectNear(headerBox.width, 1198)
    expectNear(headerBox.height, 65)
    expectNear(sideBox.x, 0)
    expectNear(sideBox.y, 65)
    expectNear(sideBox.width, 250)
    expectNear(sideBox.height, 600)
    expectNear(mainBox.x, 250)
    expectNear(mainBox.y, 65)
    expectNear(mainBox.width, 948)
    expectNear(mainBox.height, 600)

    const sectionHeaderBox = await boxOf(
      page.getByTestId("overview-section").getByTestId("section-header"),
    )
    const windowCardBox = await boxOf(page.getByTestId("overview-window-card"))
    const tableBox = await boxOf(page.getByTestId("overview-breakdown-table"))
    expectNear(sectionHeaderBox.y - mainBox.y, 16, 1.5, "header top")
    expectNear(sectionHeaderBox.height, 78, 1.5, "header height")
    expectNear(windowCardBox.y - mainBox.y, 106, 1.5, "window card top")
    expectNear(windowCardBox.height, 78, 1.5, "window card height")
    expectNear(tableBox.y - mainBox.y, 196, 1.5, "table top")
    expectNear(tableBox.height, 262, 1.5, "table height")

    await shot(page, "01-overview")

    // Copy & Download act on the section from the section header.
    await page
      .getByTestId("overview-section")
      .getByRole("button", { name: "Copy" })
      .click()
    await expect(
      page
        .getByTestId("overview-section")
        .getByRole("button", { name: "Copied" }),
    ).toBeVisible()
    const clipboardText = await page.evaluate(() =>
      navigator.clipboard.readText(),
    )
    expect(clipboardText).toContain("Context report — Pricing page copy review")
    expect(clipboardText).toContain("18.6k")

    const [overviewDownload] = await Promise.all([
      page.waitForEvent("download"),
      page
        .getByTestId("overview-section")
        .getByRole("button", { name: "Download .txt" })
        .click(),
    ])
    const overviewPath = await overviewDownload.path()
    expect(overviewDownload.suggestedFilename().endsWith(".txt")).toBe(true)
    expect(readFileSync(overviewPath, "utf8")).toContain(
      "Auto-compaction: Active · 80%",
    )

    // Clicking a category row navigates to its section; back to Overview via sidebar.
    await page.getByTestId("overview-row-messages").click()
    await expect(page.getByTestId("messages-section")).toBeVisible()
    expect(page.url()).toContain("section=messages")
    await page.getByTestId("report-nav-overview").click()
    await expect(page.getByTestId("overview-section")).toBeVisible()

    // 00 · System prompt — Raw text default, exact messages[0] Copy & Download.
    await page.getByTestId("report-nav-system").click()
    await expect(page.getByTestId("system-section")).toBeVisible()
    await expect(page.getByRole("radio", { name: "Raw text" })).toHaveAttribute(
      "aria-checked",
      "true",
    )
    await page.setViewportSize({ height: 689, width: 1200 })
    await shot(page, "00-system-raw")

    await page
      .getByTestId("system-section")
      .getByRole("button", { name: "Copy" })
      .click()
    const sysClipboard = await page.evaluate(() =>
      navigator.clipboard.readText(),
    )
    expect(sysClipboard).toBe(control.sections.system.text)
    expect(sysClipboard).toContain("<tool_instructions")

    await expect(
      page.getByTestId("system-section").getByRole("button", { name: "Copy" }),
    ).toBeVisible()

    // 02 · By source — cards at y=106, 217, 328, 439 with 99px card height.
    await page.setViewportSize({ height: 665, width: 1198 })
    await page.getByRole("radio", { name: "By source" }).click()
    const firstCard = page.getByTestId("source-card-base")
    await expect(firstCard).toBeVisible()
    const card1 = await boxOf(firstCard)
    const card2 = await boxOf(page.getByTestId("source-card-tool:mcp__github"))
    expectNear(card1.y - mainBox.y, 106, 1.5, "source card 1 top")
    expectNear(card1.height, 99, 1.5, "source card 1 height")
    expectNear(card2.y - mainBox.y, 217, 1.5, "source card 2 top")
    await expect(page.getByTestId("system-section")).toContainText(
      "41% of prompt",
    )
    await shot(page, "02-system-by-source")

    // 03 · Single source — Inner text, meta card, banner, box and footer positions.
    await page
      .getByTestId("system-section")
      .getByRole("button", { name: "MCP · github", exact: true })
      .click()
    const sourceSection = page.getByTestId("system-source-section")
    await expect(sourceSection).toBeVisible()
    await expect(page.getByTestId("source-text-box")).toContainText(
      "Conventions:",
    )
    expect(page.url()).toContain("section=system")

    const srcHeader = await boxOf(sourceSection.getByTestId("section-header"))
    const metaBox = await boxOf(page.getByTestId("source-meta-card"))
    const bannerBox = await boxOf(page.getByTestId("source-info-banner"))
    const labelBox = await boxOf(page.getByTestId("source-content-label"))
    const textBox = await boxOf(page.getByTestId("source-text-box"))
    expectNear(srcHeader.height, 56, 1.5, "source header height")
    expectNear(metaBox.y - mainBox.y, 84, 1.5, "meta card top")
    expectNear(metaBox.height, 64, 1.5, "meta card height")
    expectNear(bannerBox.y - mainBox.y, 160, 1.5, "banner top")
    expectNear(bannerBox.height, 32, 1.5, "banner height")
    expectNear(labelBox.y - mainBox.y, 204, 1.5, "label top")
    expectNear(textBox.y - mainBox.y, 232, 1.5, "box top")
    expectNear(textBox.height, 320, 1.5, "box height")
    await shot(page, "03-source-inner")

    // 09 · With XML tags — Copy & Download switch to wrapped text too.
    await page.getByRole("radio", { name: "With XML tags" }).click()
    await expect(page.getByTestId("source-text-box")).toContainText(
      "<tool_instructions",
    )
    await shot(page, "09-source-raw")
    await sourceSection.getByRole("button", { name: "Copy" }).click()
    const rawSourceClipboard = await page.evaluate(() =>
      navigator.clipboard.readText(),
    )
    const githubSource = control.sections.system.sources.find(
      (s) => s.id === "tool:mcp__github",
    )
    expect(rawSourceClipboard).toBe(githubSource?.rawText)

    // Caption rules: Base has Built-in badge and no Edit workspace; Workspace has Edit workspace.
    await page.getByTestId("report-nav-source:base").click()
    await expect(
      sourceSection
        .getByTestId("section-header")
        .getByText("Built-in", { exact: true }),
    ).toBeVisible()
    await expect(
      sourceSection.getByRole("button", { name: "Edit workspace" }),
    ).toHaveCount(0)

    await page.getByTestId("report-nav-source:workspace").click()
    const editWsButton = sourceSection.getByRole("button", {
      name: "Edit workspace",
    })
    await expect(editWsButton).toBeVisible()
    const [wsSettingsPage] = await Promise.all([
      context.waitForEvent("page"),
      editWsButton.click(),
    ])
    expect(wsSettingsPage.url()).toContain("/settings/workspaces/ws-1")
    await wsSettingsPage.close()
    await page.close()
  })

  test("04/10 tool results, 05 tools, 06 messages, 07 draft, 11 chat attachments, 08 images", async ({
    context,
    extensionId,
  }) => {
    test.setTimeout(60_000)
    await context.grantPermissions(["clipboard-read", "clipboard-write"])
    const control = createControl()
    const page = await openMockReport(
      context,
      extensionId,
      control,
      "tool-results",
    )
    const mainBox = await boxOf(page.getByRole("main"))

    // 04 · Tool calls & results.
    await expect(page.getByTestId("master-detail")).toBeVisible({
      timeout: 15_000,
    })
    const mdBox = await boxOf(page.getByTestId("master-detail"))
    expectNear(mdBox.y - mainBox.y, 106, 1.5)
    expectNear(mdBox.height, 474, 1.5)
    const detailBox = await boxOf(page.getByTestId("tool-call-detail"))
    expectNear(detailBox.x - mdBox.x, 304, 1.5)
    expectNear(detailBox.width, 604, 1.5)
    await expect(page.getByTestId("section-header")).toContainText(
      "3 shortened",
    )
    await shot(page, "04-tool-results")

    // 10 · Original toggle + exact banner & section vs single-result Copy.
    await page.getByRole("radio", { name: "Original" }).click()
    await expect(page.getByTestId("tool-call-detail")).toContainText(
      "ORIGINAL RESULT",
    )
    await expect(page.getByTestId("tool-call-detail")).toContainText(
      "19,200 characters",
    )
    await shot(page, "10-tool-results-original")

    await page.getByRole("radio", { name: "As sent" }).click()
    await page.getByRole("button", { name: "Copy result" }).click()
    const singleCopy = await page.evaluate(() => navigator.clipboard.readText())
    expect(singleCopy).toBe(
      control.sections["tool-results"].items[0]?.asSentResult,
    )

    // 05 · Tools & schemas groups, collapse, Show more, expand tool schema.
    await page.getByTestId("report-nav-tools").click()
    const toolsSection = page.getByTestId("tools-section")
    await expect(toolsSection).toBeVisible()
    await expect(toolsSection.getByTestId("section-header")).toContainText(
      "42 enabled tools",
    )
    await expect(
      toolsSection.locator(":scope > section").first(),
    ).toContainText("8 tools")
    await expect(
      toolsSection.getByRole("button", { name: /Show 6 more/ }),
    ).toBeVisible()
    await shot(page, "05-tools")

    await toolsSection.getByRole("button", { name: /Show 6 more/ }).click()
    await expect(
      toolsSection.getByRole("button", { name: "Show less" }).first(),
    ).toBeVisible()
    await toolsSection
      .getByRole("button", { name: "Show less" })
      .first()
      .click()

    // Expand schema of search_issues in MCP · github group.
    await toolsSection.getByRole("button", { name: /^search_issues/ }).click()
    await expect(
      toolsSection.getByRole("button", {
        name: "Copy search_issues schema",
      }),
    ).toBeVisible()
    // Collapsing via the expanded header hides its schema box again.
    await toolsSection.getByRole("button", { name: /^search_issues/ }).click()
    await expect(
      toolsSection.getByRole("button", {
        name: "Copy search_issues schema",
      }),
    ).toHaveCount(0)

    // 06 · Messages & summary — role filter with sums, oldest-first cards, clean text.
    await page.getByTestId("report-nav-messages").click()
    const messagesSection = page.getByTestId("messages-section")
    await expect(messagesSection).toBeVisible()
    const filterBox = await boxOf(page.getByTestId("role-filter"))
    expectNear(filterBox.y - mainBox.y, 106, 1.5)
    expectNear(filterBox.height, 34, 1.5)
    const firstMsg = page.locator('[data-report-item-id="msg-summary"]')
    const msgBox = await boxOf(firstMsg)
    expectNear(msgBox.y - mainBox.y, 152, 1.5)
    expectNear(msgBox.height, 88, 1.5)
    await expect(firstMsg).not.toContainText("<userRequest>")
    await shot(page, "06-messages")

    await page.getByRole("radio", { name: /^User ·/ }).click()
    await expect(
      messagesSection.locator('[data-report-item-id="msg-summary"]'),
    ).toHaveCount(0)
    await page.getByRole("radio", { name: /^All ·/ }).click()
    await expect(firstMsg).toBeVisible()

    // 07 · Draft & attachments — table at 106 (h 273), preview at 391 (h 176), image row "—".
    await page.getByTestId("report-nav-draft").click()
    const attSection = page.getByTestId("attachments-section")
    await expect(attSection).toBeVisible()
    await expect(attSection).toContainText("Draft & attachments")
    const attTableBox = await boxOf(page.getByTestId("attachments-table"))
    expectNear(attTableBox.y - mainBox.y, 106, 1.5)
    expectNear(attTableBox.height, 273, 1.5)
    await expect(page.getByTestId("attachments-table")).toContainText("—")

    await attSection
      .getByRole("button", { name: /Q3 roadmap — Linear/ })
      .click()
    const previewBox = await boxOf(page.getByTestId("attachment-preview-panel"))
    expectNear(previewBox.y - mainBox.y, 391, 1.5)
    expectNear(previewBox.height, 176, 1.5)
    await expect(page.getByTestId("attachment-preview-panel")).toContainText(
      "Billing revamp (Dana)",
    )
    await shot(page, "07-draft")

    // 11 · Attachments in chat — sent run labels and XML preview.
    await page.getByTestId("report-nav-attachments").click()
    await expect(attSection.getByTestId("section-header")).toContainText(
      "Attachments in chat",
    )
    await expect(attSection.getByTestId("section-header")).toContainText(
      "Already sent and repeated in every request.",
    )
    await attSection
      .getByRole("button", { name: /Acme pricing page/ })
      .first()
      .click()
    await expect(page.getByTestId("attachment-preview-panel")).toContainText(
      "Acme Pricing",
    )
    await shot(page, "11-attachments-chat")

    // 08 · Images — 3-column gallery, 187px cards, natural dimensions in captions.
    await page.getByTestId("report-nav-images").click()
    const imagesSection = page.getByTestId("images-section")
    await expect(imagesSection).toBeVisible()
    await expect(imagesSection.getByTestId("section-header")).toContainText(
      "6 images, about 1.0k tokens each",
    )
    const firstImage = page.locator('[data-report-item-id="img-1"]')
    await expect(firstImage.locator("img")).toBeVisible()
    await expect(firstImage).toContainText("1440×900")
    const imgCardBox = await boxOf(firstImage)
    expectNear(imgCardBox.y - mainBox.y, 106, 1.5)
    expectNear(imgCardBox.height, 187, 1.5)
    await shot(page, "08-images")

    // Images Copy/Download exports descriptions, never base64 payloads.
    await imagesSection.getByRole("button", { name: "Copy" }).click()
    const imgCopy = await page.evaluate(() => navigator.clipboard.readText())
    expect(imgCopy).toContain("pricing-chart.png")
    expect(imgCopy).not.toContain("data:image")

    await page.close()
  })

  test("12 & 13 global search — grouped results, jump & scroll, clear, sidebar escape", async ({
    context,
    extensionId,
  }) => {
    test.setTimeout(60_000)
    const control = createControl()
    const page = await openMockReport(context, extensionId, control, "overview")
    await expect(page.getByTestId("overview-section")).toBeVisible({
      timeout: 15_000,
    })

    const searchInput = page.getByRole("textbox", {
      name: "Search in report",
    })
    await searchInput.fill("usage cap")

    const searchResults = page.getByTestId("search-results")
    await expect(searchResults).toBeVisible({ timeout: 15_000 })
    await expect(searchResults.getByTestId("section-header")).toContainText(
      "“usage cap”",
    )
    await expect(searchResults.getByTestId("section-header")).toContainText(
      "5 matches",
    )
    await expect(searchResults.getByTestId("section-header")).toContainText(
      "Found in 3 parts of the next request.",
    )
    await expect(searchResults.locator("mark")).toHaveCount(5)

    const mainBox = await boxOf(page.getByRole("main"))
    const group1 = await boxOf(page.getByTestId("search-group-tool-results"))
    const group2 = await boxOf(page.getByTestId("search-group-messages"))
    const group3 = await boxOf(page.getByTestId("search-group-attachments"))
    expectNear(group1.y - mainBox.y, 106, 1.5)
    expectNear(group1.height, 88, 1.5)
    expectNear(group2.y - mainBox.y, 206, 1.5)
    expectNear(group2.height, 134, 1.5)
    expectNear(group3.y - mainBox.y, 352, 1.5)
    await shot(page, "12-search-results")

    // Click a match: opens its section, clears search, selects & scrolls to item.
    await page
      .getByTestId("search-group-messages")
      .getByRole("button", { name: /Assistant · Run 4/ })
      .click()
    await expect(searchInput).toHaveValue("")
    await expect(page.getByTestId("messages-section")).toBeVisible()
    expect(page.url()).toContain("section=messages")
    await expect(
      page.locator('[data-report-item-id="msg-assistant-4"]'),
    ).toBeInViewport()

    // Tool result match opens the matching call in master-detail.
    await searchInput.fill("usage cap")
    await expect(searchResults).toBeVisible()
    await page
      .getByTestId("search-group-tool-results")
      .getByRole("button", { name: /read_webpage · result/ })
      .click()
    await expect(page.getByTestId("tool-results-section")).toBeVisible()
    await expect(page.getByTestId("tool-call-detail")).toContainText(
      "read_webpage",
    )
    await expect(searchInput).toHaveValue("")

    // System source match opens that source page in Inner text mode.
    await searchInput.fill("owner/repo#number")
    await expect(page.getByTestId("search-group-system")).toBeVisible()
    await page
      .getByTestId("search-group-system")
      .getByRole("button")
      .first()
      .click()
    await expect(page.getByTestId("system-source-section")).toBeVisible()
    await expect(page.getByTestId("section-header")).toContainText(
      "MCP · github",
    )
    await expect(page.getByTestId("source-text-box")).toContainText(
      "owner/repo#number",
    )

    // 13 · Nothing found — centered state with Clear search, sidebar still works.
    await searchInput.fill("refund policy")
    const nothingFound = page.locator('[data-state="search-empty"]')
    await expect(nothingFound).toBeVisible({ timeout: 15_000 })
    await expect(nothingFound).toContainText(
      "Nothing found for “refund policy”",
    )
    await shot(page, "13-search-empty")

    await nothingFound.getByRole("button", { name: "Clear search" }).click()
    await expect(nothingFound).toHaveCount(0)
    await expect(searchInput).toHaveValue("")
    await expect(page.getByTestId("system-source-section")).toBeVisible()

    await searchInput.fill("refund policy")
    await expect(nothingFound).toBeVisible()
    await page.getByTestId("report-nav-tools").click()
    await expect(page.getByTestId("tools-section")).toBeVisible()
    await expect(searchInput).toHaveValue("")

    await page.close()
  })

  test("14 loading skeleton & 15 empty chat", async ({
    context,
    extensionId,
  }) => {
    test.setTimeout(60_000)
    const loadingControl = createControl({ pendingSummary: true })
    const loadingPage = await openMockReport(
      context,
      extensionId,
      loadingControl,
      "overview",
    )

    await expect(loadingPage.getByTestId("main-skeleton")).toBeVisible()
    await expect(
      loadingPage.getByTestId("context-report-header"),
    ).toContainText("Building snapshot…")
    await expect(
      loadingPage.getByRole("button", { name: "Refresh" }),
    ).toBeDisabled()
    await expect(
      loadingPage.getByRole("textbox", { name: "Search in report" }),
    ).toBeDisabled()
    await expect(
      loadingPage.getByTestId("context-report-header"),
    ).toContainText("Pricing page copy review · Claude Opus 5.5 · 200k window")

    const mainBox = await boxOf(loadingPage.getByRole("main"))
    const skTitle = loadingPage
      .getByTestId("main-skeleton")
      .locator(":scope > span")
      .nth(1)
    const skTitleBox = await boxOf(skTitle)
    expectNear(skTitleBox.x - mainBox.x, 20, 1)
    expectNear(skTitleBox.y - mainBox.y, 46, 1)
    await shot(loadingPage, "14-loading")
    await loadingPage.close()

    const emptySummary = makeReportSummary({
      categories: buildCategories([0, 14_200, 0, 0, 0, 0, 2_400], 0),
      freeTokens: 183_400,
      hasMessages: false,
      percentOfWindow: 8,
      totalTokens: 16_600,
      windowUsedShare: 0.083,
    })
    const emptyControl = createControl({ summary: emptySummary })
    const emptyPage = await openMockReport(
      context,
      extensionId,
      emptyControl,
      "overview",
    )
    const emptyState = emptyPage.locator('[data-state="empty-chat"]')
    await expect(emptyState).toBeVisible({ timeout: 15_000 })
    await expect(emptyState).toContainText("No messages yet")
    await expect(emptyState).toContainText("16.6k tokens")
    await expect(emptyState).toContainText("42 tools")
    await expect(emptyPage.locator("aside")).toContainText(
      "183.4k free · 92% of window",
    )
    await expect(emptyPage.locator("aside")).toContainText("Images")
    await shot(emptyPage, "15-empty-chat")

    await emptyState.getByRole("button", { name: "View system prompt" }).click()
    await expect(emptyPage.getByTestId("system-section")).toBeVisible()
    await emptyPage.close()
  })

  test("16 chat not found & 17 snapshot failed (and recovery after failed refresh)", async ({
    context,
    extensionId,
  }) => {
    test.setTimeout(60_000)
    const notFoundControl = createControl({
      failSummaryWith: "Chat not found",
    })
    const nfPage = await openMockReport(
      context,
      extensionId,
      notFoundControl,
      "overview",
    )
    const nfState = nfPage.locator('[data-state="chat-not-found"]')
    await expect(nfState).toBeVisible({ timeout: 15_000 })
    await expect(nfState).toContainText("This chat no longer exists")
    await expect(nfPage.getByTestId("context-report-header")).toContainText(
      "Chat unavailable",
    )
    await expect(nfPage.getByRole("button", { name: "Refresh" })).toHaveCount(0)
    await expect(nfPage.locator("aside")).toHaveCount(0)
    await expect(nfPage).toHaveTitle("Context report")
    await shot(nfPage, "16-chat-not-found")

    const closedPromise = nfPage.waitForEvent("close")
    await nfState.getByRole("button", { name: "Close tab" }).click()
    await closedPromise

    const failedControl = createControl({
      failSummaryWith: "MCP github request timed out",
    })
    const failPage = await openMockReport(
      context,
      extensionId,
      failedControl,
      "overview",
    )
    const failState = failPage.locator('[data-state="snapshot-failed"]')
    await expect(failState).toBeVisible({ timeout: 15_000 })
    await expect(failState).toContainText("Couldn’t build the report")
    await expect(failPage.getByRole("button", { name: "Refresh" })).toHaveCount(
      0,
    )
    await expect(failPage.locator("aside")).toHaveCount(0)
    await shot(failPage, "17-snapshot-failed")

    const [mcpSettingsPage] = await Promise.all([
      context.waitForEvent("page"),
      failState.getByRole("button", { name: "Open MCP settings" }).click(),
    ])
    expect(mcpSettingsPage.url()).toContain("sidepanel.html#/settings/mcp")
    await mcpSettingsPage.close()

    // Try again succeeds and restores the snapshot.
    failedControl.failSummaryWith = null
    await failState.getByRole("button", { name: "Try again" }).click()
    await expect(failPage.getByTestId("overview-section")).toBeVisible()

    // Failed Refresh keeps the previous snapshot on screen (caption 17).
    failedControl.failSummaryWith = "Transient network error"
    await failPage.getByRole("button", { name: "Refresh" }).click()
    await expect(failPage.getByTestId("overview-section")).toBeVisible()
    await expect(failState).toHaveCount(0)
    await expect(
      failPage.getByRole("button", { name: "Refresh" }),
    ).toBeEnabled()

    // Deleting the chat while open moves to chat-not-found even with prior data.
    failedControl.failSummaryWith = "Chat not found"
    await failPage.getByRole("button", { name: "Refresh" }).click()
    await expect(
      failPage.locator('[data-state="chat-not-found"]'),
    ).toBeVisible()
    await failPage.close()
  })

  test("18 narrow window (<900 px) section picker and unknown-window report sidebar", async ({
    context,
    extensionId,
  }) => {
    test.setTimeout(60_000)
    const control = createControl()
    const narrowPage = await openMockReport(
      context,
      extensionId,
      control,
      "messages",
      { height: 665, width: 758 },
    )
    await expect(narrowPage.getByTestId("messages-section")).toBeVisible({
      timeout: 15_000,
    })
    await expect(narrowPage.locator("aside")).not.toBeVisible()
    const picker = narrowPage.getByTestId("section-picker")
    await expect(picker).toBeVisible()
    await expect(picker).toContainText("Messages & summary")
    await expect(picker).toContainText("68.4k / 200k · 34% of window")
    await expect(narrowPage.getByText(/Snapshot from/)).not.toBeVisible()

    const pickerBox = await boxOf(picker)
    expectNear(pickerBox.height, 51, 1.5)
    expectNear(pickerBox.y, 65, 1.5)
    const selectBox = await boxOf(
      narrowPage.getByTestId("section-picker-select"),
    )
    expectNear(selectBox.width, 300, 1)
    expectNear(selectBox.height, 30, 1)
    await shot(narrowPage, "18-narrow")

    // Picker opens the list with tokens and switches sections.
    await narrowPage.getByTestId("section-picker-select").click()
    await expect(narrowPage.getByTestId("section-picker-menu")).toBeVisible()
    await narrowPage
      .getByTestId("section-picker-menu")
      .getByRole("menuitem", { name: /Tools & schemas/ })
      .click()
    await expect(narrowPage.getByTestId("tools-section")).toBeVisible()
    await expect(picker).toContainText("Tools & schemas")
    await expect(narrowPage.getByTestId("section-picker-menu")).toHaveCount(0)
    expect(narrowPage.url()).toContain("section=tools")
    await narrowPage.close()

    // Unknown window in the report: sidebar has Set context window and no threshold.
    const unknownSummary = makeReportSummary({
      contextWindow: null,
      freeTokens: null,
      isHigh: false,
      percentOfWindow: null,
      windowUsedShare: null,
    })
    const unknownPage = await openMockReport(
      context,
      extensionId,
      createControl({ summary: unknownSummary }),
      "overview",
      { height: 665, width: 1198 },
      { contextWindow: undefined },
    )
    await expect(unknownPage.getByTestId("overview-section")).toBeVisible({
      timeout: 15_000,
    })
    await expect(unknownPage.locator("aside")).toContainText("Window unknown")
    const setWinBtn = unknownPage
      .locator("aside")
      .getByRole("button", { name: "Set context window" })
    await expect(setWinBtn).toBeVisible()
    await expect(
      unknownPage.getByTestId("overview-window-bar-threshold"),
    ).toHaveCount(0)
    await expect(unknownPage.locator("aside")).toContainText("~68.4k tokens")
    await shot(unknownPage, "unknown-report")

    const [settingsPage] = await Promise.all([
      context.waitForEvent("page"),
      setWinBtn.click(),
    ])
    expect(settingsPage.url()).toContain(
      "sidepanel.html#/settings/providers/provider-1",
    )
    await settingsPage.close()
    await unknownPage.close()
  })
})
