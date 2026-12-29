import type { BrowserContext, Page } from "@playwright/test"

import { expect, test } from "../fixtures"
import {
  callBackend,
  startFakeOpenAIServer,
  waitForMessageRunStatus,
} from "./utils/backend"
import { getMessageEditor, getSendMessageButton } from "./utils/footer"

async function openReportFromComposer(
  page: Page,
  context: BrowserContext,
): Promise<Page> {
  const trigger = page.getByTestId("token-estimation")
  await expect(trigger).toBeVisible({ timeout: 15_000 })
  await trigger.click()
  const popover = page.getByTestId("context-breakdown-popover")
  await expect(popover).toBeVisible()

  const [reportPage] = await Promise.all([
    context.waitForEvent("page", { timeout: 15_000 }),
    page.getByTestId("context-breakdown-open-report").click(),
  ])
  await reportPage.waitForLoadState("domcontentloaded")
  await reportPage.setViewportSize({ height: 900, width: 1280 })

  return reportPage
}

test.describe("Context breakdown and report (real backend integration)", () => {
  test("opens the breakdown popover and full report tab with live data", async ({
    context,
    extensionId,
  }) => {
    test.setTimeout(60_000)

    const server = await startFakeOpenAIServer([
      {
        toolCalls: [
          {
            arguments: { todos: "- [x] Collect notes\n- [ ] Compare plans" },
            id: "call_todo_1",
            name: "update_todo_list",
          },
        ],
      },
      { content: "Updated the plan and prepared the comparison." },
      { content: "Second reply with details about pricing tiers." },
    ])

    try {
      const bootstrap = await context.newPage()
      await bootstrap.goto(`chrome-extension://${extensionId}/sidepanel.html`)

      const provider = await callBackend(bootstrap, "modelProviderCreate", {
        models: { "fake-model": { contextWindow: 200_000 } },
        name: "Fake",
        settings: { apiKey: "key", host: server.host },
        type: "openai",
      })
      const workspace = await callBackend(bootstrap, "workspaceCreate", {
        name: "Product",
        systemPrompt: "Always cite sources in answers.",
      })
      const { chatId } = await callBackend(
        bootstrap,
        "chatMessageSend",
        "",
        { attachments: [], content: "Compare pricing plans" },
        { contextWindow: 200_000, name: "fake-model", providerId: provider.id },
        workspace.id,
        {
          model: { name: "fake-model", providerId: provider.id },
          tools: [],
        },
      )
      await waitForMessageRunStatus(bootstrap, chatId, "completed")
      await callBackend(
        bootstrap,
        "chatMessageSend",
        chatId,
        { attachments: [], content: "What about enterprise seats?" },
        { contextWindow: 200_000, name: "fake-model", providerId: provider.id },
        workspace.id,
      )
      await waitForMessageRunStatus(bootstrap, chatId, "completed")

      // Direct backend breakdown over real RPC.
      const query = {
        chatId,
        model: {
          contextWindow: 200_000,
          name: "fake-model",
          providerId: provider.id,
        },
      }
      const summary = await callBackend(
        bootstrap,
        "chatContextBreakdownGet",
        query,
      )
      expect(summary.categories).toHaveLength(7)
      expect(summary.categories.reduce((total, c) => total + c.tokens, 0)).toBe(
        summary.totalTokens,
      )
      expect(
        summary.categories.reduce((total, c) => total + c.percent, 0),
      ).toBe(100)
      expect(summary.contextWindow).toBe(200_000)
      expect(summary.hasMessages).toBe(true)
      expect(summary.isSummarising).toBe(false)
      expect(summary.toolCount).toBeGreaterThan(0)

      const systemSection = await callBackend(
        bootstrap,
        "chatContextSectionGet",
        query,
        "system",
      )
      if (systemSection.type !== "system") {
        throw new Error("Expected system section")
      }
      expect(systemSection.text).toContain("Always cite sources in answers.")
      expect(systemSection.sources.map((s) => s.kind)).toEqual([
        "base",
        "skills",
        "workspace",
      ])
      expect(systemSection.text).toContain("<available_skills>")

      const toolResultsSection = await callBackend(
        bootstrap,
        "chatContextSectionGet",
        query,
        "tool-results",
      )
      if (toolResultsSection.type !== "tool-results") {
        throw new Error("Expected tool-results section")
      }
      expect(
        toolResultsSection.items.some((i) => i.name === "update_todo_list"),
      ).toBe(true)
      expect(
        toolResultsSection.argsTokens + toolResultsSection.resultsTokens,
      ).toBe(toolResultsSection.tokens)

      // Messages are chronological and buckets sum to category tokens.
      const messagesSection = await callBackend(
        bootstrap,
        "chatContextSectionGet",
        query,
        "messages",
      )
      if (messagesSection.type !== "messages") {
        throw new Error("Expected messages section")
      }
      expect(
        messagesSection.summaryTokens +
          messagesSection.userTokens +
          messagesSection.assistantTokens,
      ).toBe(messagesSection.tokens)

      // Real sidepanel UI on the chat route.
      const page = await context.newPage()
      await page.setViewportSize({ height: 800, width: 400 })
      await page.goto(
        `chrome-extension://${extensionId}/sidepanel.html#/w/${workspace.id}/c/${chatId}`,
      )

      const trigger = page.getByTestId("token-estimation")
      await expect(trigger).toBeVisible({ timeout: 15_000 })
      await expect(trigger).toContainText("/ 200k", { timeout: 15_000 })

      await trigger.click()
      const popover = page.getByTestId("context-breakdown-popover")
      await expect(popover).toBeVisible()
      await expect(
        page.locator('[data-testid^="context-breakdown-row-"]'),
      ).toHaveCount(7)
      await expect(popover).toContainText("Context")
      await expect(popover).toContainText("window")
      await expect(popover).toContainText("% used")
      await expect(popover).toContainText("summarised at")

      const popBox = await popover.boundingBox()
      const triggerBox = await trigger.boundingBox()
      expect(popBox).not.toBeNull()
      expect(triggerBox).not.toBeNull()
      if (popBox && triggerBox) {
        expect(popBox.x).toBeGreaterThanOrEqual(0)
        expect(popBox.x + popBox.width).toBeLessThanOrEqual(401)
        expect(popBox.y).toBeGreaterThanOrEqual(0)
        expect(popBox.y + popBox.height).toBeLessThanOrEqual(triggerBox.y + 2)
      }

      await page.screenshot({ path: "test-results/context-popup.png" })

      // Draft typed while popover is open must reach the report tab.
      await page.keyboard.press("Escape")
      await getMessageEditor(page).fill("Draft question about annual plans")

      const [reportPage] = await Promise.all([
        context.waitForEvent("page", { timeout: 15_000 }),
        (async () => {
          await trigger.click()
          await expect(popover).toBeVisible()
          await page.getByTestId("context-breakdown-open-report").click()
        })(),
      ])

      await reportPage.waitForLoadState("domcontentloaded")
      expect(reportPage.url()).toContain("context-report.html")
      expect(reportPage.url()).toContain(`chatId=${chatId}`)
      await reportPage.setViewportSize({ height: 900, width: 1280 })

      await expect(reportPage.getByTestId("overview-section")).toBeVisible({
        timeout: 20_000,
      })
      await expect(reportPage).toHaveTitle(/Context report —/)
      await expect(reportPage.getByRole("main")).toContainText(
        "Auto-compaction",
      )
      await expect(
        reportPage.getByRole("button", { name: "Refresh" }),
      ).toBeVisible()
      await expect(
        reportPage.getByRole("textbox", { name: "Search in report" }),
      ).toBeVisible()
      await reportPage.screenshot({
        path: "test-results/context-report-overview.png",
      })

      // Draft bridge over BroadcastChannel from side panel to report tab.
      await reportPage.getByTestId("report-nav-draft").click()
      await expect(reportPage.getByTestId("attachments-section")).toBeVisible()
      await expect(reportPage.getByTestId("attachments-section")).toContainText(
        "Draft question about annual plans",
        { timeout: 15_000 },
      )
      await reportPage.screenshot({
        path: "test-results/context-report-draft.png",
      })

      // System prompt By source and a single source page.
      await reportPage.getByTestId("report-nav-system").click()
      await expect(reportPage.getByTestId("system-section")).toBeVisible()
      await reportPage.getByRole("radio", { name: "By source" }).click()
      await expect(reportPage.getByTestId("system-section")).toContainText(
        "Base instructions",
      )
      await expect(reportPage.getByTestId("system-section")).toContainText(
        "Workspace · Product",
      )
      await reportPage.screenshot({
        path: "test-results/context-report-sources.png",
      })

      await reportPage
        .getByTestId("system-section")
        .getByRole("button", { name: "Base instructions", exact: true })
        .click()
      await expect(
        reportPage.getByTestId("system-source-section"),
      ).toBeVisible()
      await expect(
        reportPage.getByTestId("system-source-section"),
      ).toContainText("editable in pilot43", { ignoreCase: true })

      // Remaining sections render via sidebar.
      for (const [navTestId, sectionTestId] of [
        ["report-nav-tool-results", "tool-results-section"],
        ["report-nav-tools", "tools-section"],
        ["report-nav-messages", "messages-section"],
        ["report-nav-attachments", "attachments-section"],
        ["report-nav-images", "images-section"],
      ] as const) {
        await reportPage.getByTestId(navTestId).click()
        await expect(reportPage.getByTestId(sectionTestId)).toBeVisible()
      }

      // Download .txt from the section header works.
      const [download] = await Promise.all([
        reportPage.waitForEvent("download"),
        reportPage
          .getByRole("button", { name: "Download .txt" })
          .first()
          .click(),
      ])
      expect(download.suggestedFilename().endsWith(".txt")).toBe(true)

      // Global search finds terms from real context and jumps to a section.
      const searchInput = reportPage.getByRole("textbox", {
        name: "Search in report",
      })
      await searchInput.fill("Always cite sources")
      await expect(reportPage.getByTestId("search-results")).toBeVisible({
        timeout: 15_000,
      })
      await searchInput.clear()

      await bootstrap.close()
      await page.close()
    } finally {
      await server.close()
    }
  })

  test("isolates draft bridges between two unsaved-chat panels in one workspace", async ({
    context,
    extensionId,
  }) => {
    test.setTimeout(90_000)

    const server = await startFakeOpenAIServer([{ content: "Unused reply" }])
    const pages: Page[] = []

    try {
      const bootstrap = await context.newPage()
      pages.push(bootstrap)
      await bootstrap.goto(`chrome-extension://${extensionId}/sidepanel.html`)

      await callBackend(bootstrap, "modelProviderCreate", {
        models: { "fake-model": { contextWindow: 200_000 } },
        name: "Fake",
        settings: { apiKey: "key", host: server.host },
        type: "openai",
      })
      const workspace = await callBackend(bootstrap, "workspaceCreate", {
        name: "Shared workspace",
      })

      const pageA = await context.newPage()
      const pageB = await context.newPage()
      pages.push(pageA, pageB)
      for (const p of [pageA, pageB]) {
        await p.setViewportSize({ height: 800, width: 400 })
        await p.goto(
          `chrome-extension://${extensionId}/sidepanel.html#/w/${workspace.id}`,
        )
      }

      const draftA = "Alpha panel unsaved draft about budgets"
      const draftB = "Beta panel unsaved draft about hiring"
      await getMessageEditor(pageA).fill(draftA)
      await getMessageEditor(pageB).fill(draftB)

      const reportA = await openReportFromComposer(pageA, context)
      const reportB = await openReportFromComposer(pageB, context)
      pages.push(reportA, reportB)

      const panelA = new URL(reportA.url()).searchParams.get("panelId")
      const panelB = new URL(reportB.url()).searchParams.get("panelId")
      expect(panelA).toBeTruthy()
      expect(panelB).toBeTruthy()
      expect(panelA).not.toBe(panelB)

      await reportA.getByTestId("report-nav-draft").click()
      await reportB.getByTestId("report-nav-draft").click()
      const draftSectionA = reportA.getByTestId("attachments-section")
      const draftSectionB = reportB.getByTestId("attachments-section")
      await expect(draftSectionA).toBeVisible()
      await expect(draftSectionB).toBeVisible()

      await expect(draftSectionA).toContainText(draftA, { timeout: 15_000 })
      await expect(draftSectionB).toContainText(draftB, { timeout: 15_000 })
      await expect(draftSectionA).not.toContainText(draftB)
      await expect(draftSectionB).not.toContainText(draftA)

      // Both reports must keep receiving their own panel's later edits only.
      const draftAUpdate = "Alpha second edit 654321"
      const draftBUpdate = "Beta second edit 123456"
      await getMessageEditor(pageA).fill(`${draftA} ${draftAUpdate}`)
      await getMessageEditor(pageB).fill(`${draftB} ${draftBUpdate}`)

      await expect(draftSectionA).toContainText(draftAUpdate, {
        timeout: 15_000,
      })
      await expect(draftSectionB).toContainText(draftBUpdate, {
        timeout: 15_000,
      })
      await expect(draftSectionA).not.toContainText("Beta")
      await expect(draftSectionB).not.toContainText("Alpha")
    } finally {
      for (const p of pages.reverse()) {
        await p.close().catch(() => undefined)
      }
      await server.close()
    }
  })

  test("clears sent draft and follows the saved chat after first message", async ({
    context,
    extensionId,
  }) => {
    test.setTimeout(90_000)

    const server = await startFakeOpenAIServer([
      { content: "Here is the release plan with milestones." },
    ])
    const pages: Page[] = []

    try {
      const bootstrap = await context.newPage()
      pages.push(bootstrap)
      await bootstrap.goto(`chrome-extension://${extensionId}/sidepanel.html`)

      await callBackend(bootstrap, "modelProviderCreate", {
        models: { "fake-model": { contextWindow: 200_000 } },
        name: "Fake",
        settings: { apiKey: "key", host: server.host },
        type: "openai",
      })
      const workspace = await callBackend(bootstrap, "workspaceCreate", {
        name: "Release",
      })

      const page = await context.newPage()
      pages.push(page)
      await page.setViewportSize({ height: 800, width: 400 })
      await page.goto(
        `chrome-extension://${extensionId}/sidepanel.html#/w/${workspace.id}`,
      )

      const sentDraft = "Draft plan for the September release train"
      await getMessageEditor(page).fill(sentDraft)

      const reportPage = await openReportFromComposer(page, context)
      pages.push(reportPage)
      expect(new URL(reportPage.url()).searchParams.get("chatId")).toBeNull()
      expect(new URL(reportPage.url()).searchParams.get("panelId")).toBeTruthy()

      await reportPage.getByTestId("report-nav-draft").click()
      const draftSection = reportPage.getByTestId("attachments-section")
      await expect(draftSection).toBeVisible()
      await expect(draftSection).toContainText(sentDraft, { timeout: 15_000 })

      await getSendMessageButton(page).click()
      await expect(page).toHaveURL(/#\/w\/[^/]+\/c\/[^/?#]+/, {
        timeout: 15_000,
      })
      await waitForMessageRunStatus(
        page,
        page.url().match(/\/c\/([^/?#]+)/)?.[1] ?? "",
        "completed",
      )

      // Report follows the same panelId into the saved chat and drops the draft.
      await expect(draftSection).not.toContainText(sentDraft, {
        timeout: 15_000,
      })
      await reportPage.getByTestId("report-nav-messages").click()
      await expect(reportPage.getByTestId("messages-section")).toContainText(
        sentDraft,
        { timeout: 15_000 },
      )
    } finally {
      for (const p of pages.reverse()) {
        await p.close().catch(() => undefined)
      }
      await server.close()
    }
  })
})
