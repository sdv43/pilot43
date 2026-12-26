import type { Page } from "@playwright/test"

import { test } from "../fixtures"
import { builtinSkill, seedMocks, skills, workspaces } from "./seed"

/** `SCREENS_THEME=dark` renders the dark theme into `screens-dark`. */
const theme = process.env.SCREENS_THEME === "dark" ? "dark" : "light"
const outDir = `test-results/screens${theme === "dark" ? "-dark" : ""}`

async function shot(page: Page, name: string) {
  await page.waitForTimeout(150)
  await page.screenshot({ path: `${outDir}/${name}.png` })
}

test.beforeEach(async ({ sidepanelPage }) => {
  seedMocks(sidepanelPage.mocks)
  await sidepanelPage.mockLocalStorage({ lastSelectedWorkspaceId: "w1", theme })
})

test("chat", async ({ sidepanelPage }) => {
  await sidepanelPage.open()
  const { page } = sidepanelPage
  await page.getByText("Find open GitHub issues").waitFor()
  await shot(page, "chat-conversation")

  await page.getByTestId("workspace-switcher").click()
  await page.getByRole("menu", { name: "Workspaces" }).waitFor()
  await shot(page, "chat-workspace-menu")
})

test("history", async ({ sidepanelPage }) => {
  await sidepanelPage.open()
  const { page } = sidepanelPage
  await page.getByRole("button", { name: "Chat history" }).click()
  await page.getByText("Pricing issues triage").waitFor()
  await shot(page, "history")
})

test("settings", async ({ sidepanelPage }) => {
  await sidepanelPage.open()
  const { page } = sidepanelPage
  for (const tab of [
    "general",
    "workspaces",
    "providers",
    "skills",
    "mcp",
    "prompts",
  ]) {
    await page.goto(`${page.url().split("#")[0]}#/settings/${tab}`)
    await shot(page, `settings-${tab}`)
  }
})

test("settings pages", async ({ sidepanelPage }) => {
  await sidepanelPage.open()
  const { page } = sidepanelPage
  const pages: [string, string][] = [
    ["settings-workspace-edit", "#/settings/workspaces/w1"],
    ["settings-provider-new", "#/settings/providers/new"],
    ["settings-provider-edit", "#/settings/providers/p1"],
    ["settings-mcp-new", "#/settings/mcp/new"],
    ["settings-mcp-edit", "#/settings/mcp/github"],
    ["settings-prompt-edit", "#/settings/prompts/p1"],
  ]
  for (const [name, hash] of pages) {
    await page.goto(`${page.url().split("#")[0]}${hash}`)
    await shot(page, name)
  }

  // Figma 33: the Models card with gpt-5 expanded (levels, context window).
  await page.goto(`${page.url().split("#")[0]}#/settings/providers/p1`)
  await page.getByLabel("Context window of gpt-5").scrollIntoViewIfNeeded()
  await page.getByText("Models · 3").scrollIntoViewIfNeeded()
  await shot(page, "settings-provider-models")
})

test("chat states", async ({ sidepanelPage }) => {
  await sidepanelPage.open()
  const { page } = sidepanelPage
  const base = () => page.url().split("#")[0]

  for (const chat of ["c3", "c4", "c5"]) {
    await page.goto(`${base()}#/w/w1/c/${chat}`)
    await page.getByTestId("message-run").first().waitFor()
    await shot(page, `chat-${chat}`)
  }

  await page.goto(`${base()}#/w/w1/c/c1`)
  await page.getByTestId("agent-steps-summary").click()
  await shot(page, "chat-steps-open")
  await page.getByTestId("assistant-tool").first().click()
  await page.getByTestId("tool-call-details").waitFor()
  await shot(page, "chat-tool-details")
  await page.keyboard.press("Escape")

  await page.getByRole("button", { name: "Select model" }).click()
  await shot(page, "chat-model-menu")
  const groupToggle = page
    .getByRole("menu", { name: "Models" })
    .getByRole("group")
    .first()
    .getByRole("button")
  await groupToggle.click()
  await shot(page, "chat-model-menu-collapsed")
  await groupToggle.click()
  await page.keyboard.press("Escape")

  await page.getByRole("button", { name: "Tools" }).click()
  await shot(page, "chat-tools-menu")
  await page.keyboard.press("Escape")

  await page.getByRole("button", { name: "Attach files" }).click()
  await shot(page, "chat-attach-menu")
  await page.keyboard.press("Escape")

  await page.goto(`${base()}#/w/w1`)
  await page.getByTestId("empty-chat").waitFor()
  await shot(page, "chat-new")
  await page.getByTestId("message-editor").fill("/")
  await shot(page, "chat-prompt-menu")
})

test("toasts", async ({ sidepanelPage }) => {
  const { mocks } = sidepanelPage
  mocks.dataDeleteAll = async () => workspaces[0]
  mocks.appSettingsUpdate = async () => {
    throw new Error("storage quota exceeded. Free up space and try again.")
  }
  await sidepanelPage.open()
  const { page } = sidepanelPage
  await page.evaluate(() => {
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText: () => Promise.resolve() },
    })
  })
  const base = () => page.url().split("#")[0]

  await page.goto(`${base()}#/w/w1/c/c1`)
  await page.getByRole("button", { name: "Copy message" }).first().click()

  await page.goto(`${base()}#/settings/general`)
  await page.getByTestId("delete-all-data").click()
  await page.getByTestId("confirm-dialog-input").fill("DELETE")
  await page.getByTestId("confirm-dialog-confirm").click()

  await page.goto(`${base()}#/settings/general`)
  await page.getByTestId("chat-retention-select").selectOption("90")
  await page.getByRole("alert").nth(2).waitFor()
  // Let the entry animation finish.
  await page.waitForTimeout(250)
  await shot(page, "toasts")
})

test("fixes", async ({ sidepanelPage }) => {
  await sidepanelPage.open()
  const { page } = sidepanelPage
  const base = () => page.url().split("#")[0]

  // Selected text in the editor stays readable.
  await page.goto(`${base()}#/w/w1/c/c4`)
  const editor = page.getByTestId("message-editor")
  await editor.fill("Summarize the open pricing issues for the team")
  await editor.selectText()
  await shot(page, "fix-editor-selection")
  await editor.fill("")

  // Plan tab tucked behind the composer, then opened in place.
  await shot(page, "fix-todo-list")
  await page.getByTestId("todo-list-trigger").click()
  await page.getByTestId("todo-list-item").first().waitFor()
  await shot(page, "fix-todo-list-open")
  await page.keyboard.press("Escape")

  // Page preview wraps long lines.
  await page.getByRole("button", { name: "Attach files" }).click()
  await page.getByTestId("attach-menu-tab").first().click()
  await page.getByTestId("attach-menu-attach-tabs").click()
  await page
    .getByTestId("attachment-badge")
    .first()
    .getByRole("button")
    .first()
    .click()
  await page.getByTestId("attachment-preview").waitFor()
  await shot(page, "fix-attachment-preview")
  await page.keyboard.press("Escape")

  // Provider type picker in a narrow panel.
  await page.setViewportSize({ height: 720, width: 320 })
  await page.goto(`${base()}#/settings/providers/new`)
  await shot(page, "fix-provider-narrow")
  await page.setViewportSize({ height: 720, width: 400 })

  // Permission selector menu.
  await page.goto(`${base()}#/settings/workspaces/w1`)
  await page.getByTestId("workspace-mcp-row").click()
  await page.getByRole("button", { name: "Expand Built-in tools" }).click()
  await page.getByTestId("permission-tool").nth(1).getByRole("button").click()
  await page.getByRole("menuitemradio").first().waitFor()
  await page.getByTestId("permission-group").first().scrollIntoViewIfNeeded()
  await shot(page, "fix-permission-menu")
})

test("skills screens", async ({ sidepanelPage }) => {
  const { mocks, page } = sidepanelPage
  const base = () => page.url().split("#")[0]
  const skillShot = async (name: string) => {
    await page.mouse.move(0, 0)
    await shot(page, name)
  }

  const skillIds = skills.map((skill) => skill.id)
  const enabledIds = [skills[0].id, skills[1].id, builtinSkill.id]

  const productResearch = {
    ...workspaces[0],
    color: "blue" as const,
    mcpServers: ["github", "linear", "figma"],
    name: "Product Research",
    skills: {
      disabled: skillIds.filter((id) => !enabledIds.includes(id)),
      enableNewSkills: true,
      enabled: [],
    },
    systemPrompt:
      "You are a product research assistant. Cite sources, prefer primary data, and summarise findings as short bullet lists.",
    toolPermissions: {
      mcp: {
        github: {
          level: "ask" as const,
          tools: {
            mcp__github__get_issue: "allow" as const,
            mcp__github__list_issues: "allow" as const,
            mcp__github__search_issues: "allow" as const,
          },
        },
      },
    },
  }
  const sideProjectSkills = {
    disabled: [skills[1].id, skills[3].id],
    enableNewSkills: true,
    enabled: [skills[2].id],
  }
  const mockWorkspaces = [
    productResearch,
    { ...workspaces[1], name: "Engineering", skills: productResearch.skills },
    { ...workspaces[2], name: "Marketing", skills: productResearch.skills },
    {
      id: "w4",
      lastSelectedChatId: null,
      name: "Personal",
      skills: sideProjectSkills,
    },
  ]

  mocks.workspaceGet = async () => mockWorkspaces
  mocks.workspaceUpdate = async (workspace) => workspace
  mocks.mcpServerGet = async () => [
    { name: "github", type: "http", url: "https://github.example.com/mcp" },
    { name: "linear", type: "http", url: "https://linear.example.com/mcp" },
    { name: "figma", type: "http", url: "https://figma.example.com/mcp" },
    { name: "filesystem", type: "http", url: "https://fs.example.com/mcp" },
  ]
  mocks.modelToolGet = async () =>
    ["fetch", "read_webpage", "run_js", "generate_file"].map((name) => ({
      description: `${name} description`,
      id: name,
      name,
      shortDescription: `${name} short description`,
    }))
  mocks.mcpServerToolsGet = async (server) =>
    Array.from({ length: 12 }, (_, index) => ({
      description: `${server.name} tool ${index + 1}`,
      id: `mcp__${server.name}__tool_${index + 1}`,
      name: `mcp__${server.name}__tool_${index + 1}`,
    }))

  // 1 · Settings — Skills (pr-review on all 4; make 2 of 4 workspaces for variety below)
  await sidepanelPage.open()
  await page.goto(`${base()}#/settings/skills`)
  await skillShot("skills-01-settings")

  // 2 · Add skill
  await page.getByTestId("new-skill").click()
  await skillShot("skills-02-add")

  // 10 · Validation errors
  await page.getByTestId("skill-name-input").fill("Release Notes!")
  await page.getByTestId("skill-save").click()
  await skillShot("skills-10-validation-errors")

  // 11 · Import error (fresh form, then failed import)
  await page.goto(`${base()}#/settings/skills/new`)
  await page.reload()
  await page.getByTestId("skill-file-input").setInputFiles({
    buffer: Buffer.from("plain notes without front matter"),
    mimeType: "text/markdown",
    name: "notes.md",
  })
  await skillShot("skills-11-import-error")

  // 3 · Edit skill
  await page.goto(`${base()}#/settings/skills/s-release-notes`)
  await skillShot("skills-03-edit")

  // 4 · Delete skill
  await page.getByRole("button", { name: "Delete", exact: true }).click()
  await page.getByRole("dialog").waitFor()
  await skillShot("skills-04-delete")
  await page.keyboard.press("Escape")

  // 8 · Built-in skill
  await page.goto(`${base()}#/settings/skills/${builtinSkill.id}`)
  await skillShot("skills-08-builtin")

  // 5 · Edit workspace
  await page.goto(`${base()}#/settings/workspaces/w1`)
  await skillShot("skills-05-edit-workspace")

  // 6 · Workspace skills
  await page.getByTestId("workspace-skills-row").click()
  await skillShot("skills-06-workspace-skills")

  // 7 · Workspace MCP & tools
  await page.goto(`${base()}#/settings/workspaces/w1`)
  await page.getByTestId("workspace-mcp-row").click()
  await skillShot("skills-07-workspace-mcp")

  // 9 · No skills yet (user skills list is empty; built-in stays)
  mocks.skillGet = async () => [builtinSkill]
  await page.goto(`${base()}#/settings/skills`)
  await page.reload()
  await skillShot("skills-09-no-skills")
})
