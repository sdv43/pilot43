import type { McpServer, ModelTool, Skill, Workspace } from "@pilot43/protocol"
import { expect, type MockedApi, test } from "../fixtures"
import { confirmDialog, getConfirmDialog, openSettings } from "./utils/settings"

const builtinSkillCreator: Skill = {
  builtin: true,
  description:
    "Helps you write a new skill from a chat. Use when asked to create or improve a skill.",
  id: "builtin-skill-creator",
  instructions:
    "# Skill creator\n\n1. Ask what the skill should do and when to use it.\n2. Propose a name and description.",
  name: "skill-creator",
}

function userSkill(
  name: string,
  description: string,
  instructions = "# Steps\n\n1. Do the work.",
): Skill {
  return {
    builtin: false,
    description,
    id: `skill-${name}`,
    instructions,
    name,
  }
}

function mockServer(name: string): McpServer {
  return { name, type: "http", url: `https://mcp.example.com/${name}` }
}

function builtinModelTool(name: string): ModelTool {
  return {
    defaultEnabled: true,
    description: `${name} description`,
    id: name,
    name,
  }
}

/** Mirrors the workspace distribution in the Figma Skills mock. */
function seedFigmaWorkspaces(): Workspace[] {
  const skillId = (name: string) => `skill-${name}`
  const productResearchSkills = {
    disabled: [skillId("competitor-research"), skillId("meeting-notes")],
    enableNewSkills: true,
    enabled: [],
  }

  return [
    {
      color: "blue",
      id: "w1",
      lastSelectedChatId: null,
      mcpServers: ["github", "linear", "figma"],
      name: "Product Research",
      skills: productResearchSkills,
      systemPrompt:
        "You are a product research assistant. Cite sources, prefer primary data, and summarise findings as short bullet lists.",
      toolPermissions: {
        mcp: {
          github: {
            level: "ask",
            tools: {
              mcp__github__list_issues: "allow",
              mcp__github__search: "allow",
              mcp__github__get_issue: "allow",
            },
          },
        },
      },
    },
    {
      id: "w2",
      lastSelectedChatId: null,
      name: "Personal",
      skills: productResearchSkills,
    },
    {
      id: "w3",
      lastSelectedChatId: null,
      name: "Acme Engineering",
      skills: productResearchSkills,
    },
    {
      id: "w4",
      lastSelectedChatId: null,
      name: "Side Projects",
      skills: {
        disabled: [skillId("release-notes"), skillId("meeting-notes")],
        enableNewSkills: true,
        enabled: [skillId("competitor-research")],
      },
    },
  ]
}

function setupSkillsMocks(
  sidepanelPage: { mocks: MockedApi },
  options: { userSkills?: Skill[]; workspaces?: Workspace[] } = {},
) {
  const state = {
    mcpServers: ["github", "linear", "figma", "filesystem"].map(mockServer),
    userSkills: options.userSkills ?? [
      userSkill(
        "pr-review",
        "Review a GitHub pull request for bugs and risky changes",
      ),
      userSkill(
        "release-notes",
        "Turn merged PRs and issues into release notes",
      ),
      userSkill(
        "competitor-research",
        "Compare products and collect sources into a table",
      ),
      userSkill(
        "meeting-notes",
        "Summarise a transcript into decisions and action items",
      ),
    ],
    workspaces: options.workspaces ?? seedFigmaWorkspaces(),
  }
  const mocks = sidepanelPage.mocks

  mocks.appSettingsGet = async () => ({ id: "app" })
  mocks.chatGetByWorkspace = async () => []
  mocks.chatMessageRunGet = async () => []
  mocks.chatTokenEstimateGet = async () => 0
  mocks.mcpServerGet = async () => state.mcpServers
  mocks.mcpServerToolsGet = async (server) => [
    {
      defaultEnabled: true,
      description: `Search ${server.name}`,
      id: `mcp__${server.name}__search`,
      name: `mcp__${server.name}__search`,
      shortDescription: `Search ${server.name}`,
    },
  ]
  mocks.modelToolGet = async () =>
    ["fetch", "read_webpage", "run_js", "generate_file"].map(builtinModelTool)
  mocks.modelProviderGet = async () => []
  mocks.modelProviderModelGet = async () => []
  mocks.promptGet = async () => []
  mocks.pageContentGet = async () => []
  mocks.pageContentSelectionGet = async () => null
  mocks.workspaceGet = async () => state.workspaces
  mocks.workspaceCreate = async (workspace) => {
    const created: Workspace = {
      ...workspace,
      id: `w-new-${state.workspaces.length + 1}`,
      lastSelectedChatId: null,
    }
    state.workspaces = [...state.workspaces, created]
    return created
  }
  mocks.workspaceUpdate = async (workspace) => {
    state.workspaces = state.workspaces.map((item) =>
      item.id === workspace.id ? workspace : item,
    )
    return workspace
  }
  mocks.skillGet = async () => [...state.userSkills, builtinSkillCreator]
  mocks.skillCreate = async (skill) => {
    const created = {
      ...skill,
      builtin: false,
      id: `skill-created-${state.userSkills.length + 1}`,
    }
    state.userSkills = [...state.userSkills, created]
    return created
  }
  mocks.skillUpdate = async (skill) => {
    state.userSkills = state.userSkills.map((item) =>
      item.id === skill.id ? skill : item,
    )
    return skill
  }
  mocks.skillDelete = async (id) => {
    state.userSkills = state.userSkills.filter((item) => item.id !== id)
    state.workspaces = state.workspaces.map((workspace) =>
      workspace.skills
        ? {
            ...workspace,
            skills: {
              ...workspace.skills,
              disabled: workspace.skills.disabled.filter(
                (skillId) => skillId !== id,
              ),
              enabled: workspace.skills.enabled.filter(
                (skillId) => skillId !== id,
              ),
            },
          }
        : workspace,
    )
  }

  return state
}

test.describe("Skills settings", () => {
  test("lists groups with workspace usage labels and filters by search", async ({
    sidepanelPage,
  }) => {
    setupSkillsMocks(sidepanelPage)
    const page = sidepanelPage.page

    await sidepanelPage.open()
    await openSettings(page, "Skills")

    await expect(page).toHaveURL(/#\/settings\/skills$/)
    await expect(page.getByTestId("settings-tab-skills")).toHaveAttribute(
      "aria-current",
      "page",
    )

    const mySkills = page.getByRole("region", { name: /My skills/i })
    const builtin = page.getByRole("region", { name: /Built-in/i })

    await expect(mySkills.getByTestId("skill-row")).toHaveCount(4)
    await expect(builtin.getByTestId("skill-row")).toHaveCount(1)

    await expect(
      mySkills.getByTestId("skill-row").filter({ hasText: "pr-review" }),
    ).toContainText("On in all workspaces")
    await expect(
      mySkills.getByTestId("skill-row").filter({ hasText: "release-notes" }),
    ).toContainText("On in 3 of 4 workspaces")
    await expect(
      mySkills
        .getByTestId("skill-row")
        .filter({ hasText: "competitor-research" }),
    ).toContainText("On in 1 of 4 workspaces")
    await expect(
      mySkills.getByTestId("skill-row").filter({ hasText: "meeting-notes" }),
    ).toContainText("Not used")

    await page.getByLabel("Search skills").fill("transcript")
    await expect(mySkills.getByTestId("skill-row")).toHaveCount(1)
    await expect(builtin.getByTestId("skill-row")).toHaveCount(0)
  })

  test("shows the empty My skills state while Built-in skills remain", async ({
    sidepanelPage,
  }) => {
    setupSkillsMocks(sidepanelPage, { userSkills: [] })
    const page = sidepanelPage.page

    await sidepanelPage.open()
    await openSettings(page, "Skills")

    await expect(page.getByTestId("skills-empty-state")).toContainText(
      "No skills yet",
    )
    await expect(page.getByTestId("skills-empty-state")).toContainText(
      "Teach the assistant a repeatable task. Write a skill or import a SKILL.md file.",
    )
    await expect(
      page.getByRole("region", { name: /Built-in/i }).getByTestId("skill-row"),
    ).toHaveCount(1)

    await page.getByTestId("empty-new-skill").click()
    await expect(page).toHaveURL(/#\/settings\/skills\/new$/)
  })

  test("creates and edits a user skill", async ({ sidepanelPage }) => {
    const state = setupSkillsMocks(sidepanelPage)
    const page = sidepanelPage.page

    await sidepanelPage.open()
    await openSettings(page, "Skills")
    await page.getByTestId("new-skill").click()

    await expect(page.getByRole("heading", { name: "Add skill" })).toBeVisible()
    await page.getByTestId("skill-name-input").fill("weekly-digest")
    await page
      .getByTestId("skill-description-input")
      .fill("Summarise weekly updates")
    await page
      .getByTestId("skill-instructions-input")
      .fill("# Digest\n\n1. Group by topic.")
    await page.getByTestId("skill-save").click()

    await expect(page).toHaveURL(/#\/settings\/skills$/)
    await expect(page.getByTestId("skill-row")).toHaveCount(6)
    expect(state.userSkills.at(-1)).toMatchObject({
      description: "Summarise weekly updates",
      name: "weekly-digest",
    })

    await page
      .getByTestId("skill-row")
      .filter({ hasText: "weekly-digest" })
      .click()
    await expect(
      page.getByRole("heading", { name: "Edit skill" }),
    ).toBeVisible()
    await expect(page.getByTestId("skill-name-input")).toHaveValue(
      "weekly-digest",
    )
    await page
      .getByTestId("skill-description-input")
      .fill("Summarise weekly product updates")
    await page.getByTestId("skill-save").click()

    await expect(page).toHaveURL(/#\/settings\/skills$/)
    expect(
      state.userSkills.find((skill) => skill.name === "weekly-digest")
        ?.description,
    ).toBe("Summarise weekly product updates")
  })

  test("shows validation and duplicate name errors", async ({
    sidepanelPage,
  }) => {
    const state = setupSkillsMocks(sidepanelPage)
    const page = sidepanelPage.page

    await sidepanelPage.open()
    await openSettings(page, "Skills")
    await page.getByTestId("new-skill").click()

    await page.getByTestId("skill-name-input").fill("Release Notes!")
    await page.getByTestId("skill-save").click()

    await expect(
      page.getByText("Use lowercase letters, numbers and hyphens"),
    ).toBeVisible()
    await expect(
      page.getByText("Add a description so the model knows when to use it."),
    ).toBeVisible()
    await expect(
      page.getByText("Add instructions for the model."),
    ).toBeVisible()
    expect(state.userSkills).toHaveLength(4)

    await page.getByTestId("skill-name-input").fill("release-notes")
    await page.getByTestId("skill-save").click()
    await expect(
      page.getByText("A skill with this name already exists"),
    ).toBeVisible()

    // Built-in names also count as taken.
    await page.getByTestId("skill-name-input").fill("skill-creator")
    await page.getByTestId("skill-save").click()
    await expect(
      page.getByText("A skill with this name already exists"),
    ).toBeVisible()
  })

  test("imports SKILL.md fields and keeps form values on import error", async ({
    sidepanelPage,
  }) => {
    const state = setupSkillsMocks(sidepanelPage)
    const page = sidepanelPage.page

    await sidepanelPage.open()
    await openSettings(page, "Skills")
    await page.getByTestId("new-skill").click()

    await page.getByTestId("skill-name-input").fill("my-draft-name")
    await page.getByTestId("skill-file-input").setInputFiles({
      buffer: Buffer.from("just notes, no front matter"),
      mimeType: "text/markdown",
      name: "notes.md",
    })

    const importError = page.getByTestId("skill-import-error")
    await expect(importError).toBeVisible()
    await expect(importError).toContainText("Couldn’t import notes.md")
    await expect(importError).toContainText(
      "Add name and description to the front matter at the top of the file, then import again.",
    )
    await expect(page.getByTestId("skill-name-input")).toHaveValue(
      "my-draft-name",
    )

    await page.getByTestId("skill-file-input").setInputFiles({
      buffer: Buffer.from(
        "---\nname: imported-skill\ndescription: Imported from file\n---\n\n# Imported steps\n\n1. First.\n",
      ),
      mimeType: "text/markdown",
      name: "SKILL.md",
    })

    await expect(importError).toHaveCount(0)
    await expect(page.getByTestId("skill-name-input")).toHaveValue(
      "imported-skill",
    )
    await expect(page.getByTestId("skill-description-input")).toHaveValue(
      "Imported from file",
    )
    await expect(page.getByTestId("skill-instructions-input")).toHaveValue(
      "# Imported steps\n\n1. First.",
    )

    await page.getByTestId("skill-save").click()
    await expect(page).toHaveURL(/#\/settings\/skills$/)
    expect(state.userSkills.at(-1)?.name).toBe("imported-skill")
  })

  test("imports multiline YAML fields and reports invalid YAML", async ({
    sidepanelPage,
  }) => {
    setupSkillsMocks(sidepanelPage)
    const page = sidepanelPage.page

    await sidepanelPage.open()
    await openSettings(page, "Skills")
    await page.getByTestId("new-skill").click()

    await page.getByTestId("skill-file-input").setInputFiles({
      buffer: Buffer.from(
        "---\nname: yaml-skill\ndescription: First line\n  second line\ntags:\n- a\n- b\n---\n\n1. Run step\n",
      ),
      mimeType: "text/markdown",
      name: "SKILL.md",
    })

    await expect(page.getByTestId("skill-name-input")).toHaveValue("yaml-skill")
    await expect(page.getByTestId("skill-description-input")).toHaveValue(
      "First line second line",
    )
    await expect(page.getByTestId("skill-instructions-input")).toHaveValue(
      "1. Run step",
    )

    await page.getByTestId("skill-file-input").setInputFiles({
      buffer: Buffer.from(
        '---\nname: "unclosed\ndescription: broken\n---\nBody',
      ),
      mimeType: "text/markdown",
      name: "broken.md",
    })

    const importError = page.getByTestId("skill-import-error")
    await expect(importError).toBeVisible()
    await expect(importError).toContainText(
      "The front matter at the top of the file has invalid YAML. Fix it or check the file format, then import again.",
    )
    await expect(page.getByTestId("skill-name-input")).toHaveValue("yaml-skill")
  })

  test("confirms skill deletion and removes it from workspace selections", async ({
    sidepanelPage,
  }) => {
    const state = setupSkillsMocks(sidepanelPage)
    const page = sidepanelPage.page

    await sidepanelPage.open()
    await openSettings(page, "Skills")

    await page
      .getByTestId("skill-row")
      .filter({ hasText: "release-notes" })
      .click()
    await page.getByRole("button", { name: "Delete", exact: true }).click()

    const dialog = getConfirmDialog(page)
    await expect(dialog).toBeVisible()
    await expect(dialog).toContainText("Delete “release-notes”?")
    await expect(dialog).toContainText(
      "The skill is removed from the 3 workspaces that use it. Chats keep their history. This can’t be undone.",
    )

    await confirmDialog(page)

    await expect(page).toHaveURL(/#\/settings\/skills$/)
    expect(state.userSkills.map((skill) => skill.name)).not.toContain(
      "release-notes",
    )
    expect(
      JSON.stringify(state.workspaces.map((workspace) => workspace.skills)),
    ).not.toContain("skill-release-notes")
  })

  test("opens a built-in skill read-only without Save or Delete", async ({
    sidepanelPage,
  }) => {
    setupSkillsMocks(sidepanelPage)
    const page = sidepanelPage.page

    await sidepanelPage.open()
    await openSettings(page, "Skills")

    await page
      .getByTestId("skill-row")
      .filter({ hasText: "skill-creator" })
      .click()

    await expect(
      page.getByRole("heading", { name: "Built-in skill" }),
    ).toBeVisible()
    await expect(page.getByTestId("builtin-skill-banner")).toContainText(
      "Built-in skills can’t be edited",
    )
    await expect(page.getByTestId("builtin-skill-banner")).toContainText(
      "You can switch this skill off in each workspace.",
    )
    await expect(page.getByTestId("skill-save")).toHaveCount(0)
    await expect(
      page.getByRole("button", { name: "Delete", exact: true }),
    ).toHaveCount(0)
    await expect(
      page.getByRole("textbox", { name: "Name", exact: true }),
    ).toHaveAttribute("readonly", "")
  })
})

test.describe("Workspace skills and MCP subpages", () => {
  test("shows summaries and applies or cancels subpage edits via Done/Cancel", async ({
    sidepanelPage,
  }) => {
    const state = setupSkillsMocks(sidepanelPage)
    const page = sidepanelPage.page

    await sidepanelPage.open()
    await openSettings(page, "Workspaces")
    await page.getByRole("button", { name: "Edit Product Research" }).click()

    await expect(
      page.getByRole("heading", { name: "Edit workspace" }),
    ).toBeVisible()
    await expect(page.getByTestId("workspace-skills-row")).toContainText(
      "3 of 5 skills on",
    )
    await expect(page.getByTestId("workspace-skills-row")).toContainText(
      "pr-review, release-notes, skill-creator",
    )
    await expect(page.getByTestId("workspace-mcp-row")).toContainText(
      "3 of 4 servers on",
    )
    await expect(page.getByTestId("workspace-mcp-row")).toContainText(
      "Built-in tools · 3 custom permissions",
    )
    await expect(page.getByTestId("permission-group")).toHaveCount(0)
    await expect(page.getByTestId("workspace-skills-section")).toContainText(
      "Skills",
    )
    await expect(
      page.getByTestId("workspace-skills-section").getByRole("button"),
    ).toHaveCount(1)
    await expect(page.getByTestId("workspace-mcp-section")).toContainText(
      "MCP servers & tools",
    )
    await expect(
      page.getByTestId("workspace-mcp-section").getByRole("button"),
    ).toHaveCount(1)
    await expect(
      page
        .getByTestId("workspace-skills-section")
        .getByText("MCP servers & tools", { exact: true }),
    ).toHaveCount(0)

    // Skills subpage: Done commits into the workspace draft, Save persists.
    await page.getByTestId("workspace-skills-row").click()
    await expect(
      page.getByRole("heading", { name: "Skills · Product Research" }),
    ).toBeVisible()
    await expect(page.getByTestId("skills-enable-new")).toBeChecked()

    await page.getByTestId("workspace-skill-meeting-notes").check()
    await page.getByTestId("workspace-skills-done").click()

    await expect(page).toHaveURL(/#\/settings\/workspaces\/w1$/)
    await expect(page.getByTestId("workspace-skills-row")).toContainText(
      "4 of 5 skills on",
    )

    await page.getByTestId("workspace-save").click()
    await expect(page.getByTestId("workspace-row").first()).toBeVisible()
    expect(
      state.workspaces.find((workspace) => workspace.id === "w1")?.skills,
    ).toEqual({
      disabled: ["skill-competitor-research"],
      enableNewSkills: true,
      enabled: [],
    })

    // Reopen and verify Cancel on a subpage discards local edits.
    await page.getByRole("button", { name: "Edit Product Research" }).click()
    await page.getByTestId("workspace-skills-row").click()
    await expect(
      page.getByTestId("workspace-skill-meeting-notes"),
    ).toBeChecked()
    await page.getByTestId("workspace-skill-meeting-notes").uncheck()
    await page.getByRole("button", { name: "Cancel" }).click()

    await expect(page.getByTestId("workspace-skills-row")).toContainText(
      "4 of 5 skills on",
    )

    // MCP subpage reuses server groups and permission controls.
    await page.getByTestId("workspace-mcp-row").click()
    await expect(
      page.getByRole("heading", { name: "MCP & tools · Product Research" }),
    ).toBeVisible()
    await expect(page.getByTestId("permission-group")).toHaveCount(5)
    await expect(page.getByTestId("workspace-mcp-linear")).toBeChecked()
    await page.getByTestId("workspace-mcp-linear").uncheck()
    await page.getByTestId("workspace-mcp-done").click()

    await expect(page.getByTestId("workspace-mcp-row")).toContainText(
      "2 of 4 servers on",
    )
  })
})
