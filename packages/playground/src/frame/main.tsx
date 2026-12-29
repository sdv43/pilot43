import "@pilot43/web/styles.css"

import "./frame.module.css"

import type { Theme } from "@pilot43/web/theme"

import { mountApp, mountContextReport } from "@pilot43/web"
import { useStore } from "@pilot43/web/store"
import { makeFixtureChat } from "@pilot43/web/testing/context-report-fixtures"
import { applyTheme } from "@pilot43/web/theme"
import { StrictMode } from "react"
import { createRoot } from "react-dom/client"

import type { PrototypeState, ScenarioDefinition } from "../shared/types"

import { createMockClient } from "../mock/createMockApiClient"
import { getPrototype } from "../shared/prototype-registry"
import { getScenario, scenarios } from "../shared/scenarios"
import s from "./frame.module.css"
import { installFrameScrollIsolation } from "./isolate-scroll"
import { PrototypeHost } from "./PrototypeHost"
import { createSetupContext } from "./setup"

installFrameScrollIsolation()

const params = new URLSearchParams(window.location.search)

const themeParam = params.get("theme")
const theme: Theme =
  themeParam === "light" || themeParam === "dark" || themeParam === "system"
    ? themeParam
    : "light"

useStore.setState({ theme })
applyTheme(theme)

window.addEventListener("message", (event: MessageEvent<unknown>) => {
  if (event.origin !== window.location.origin) return
  const data = event.data
  if (
    typeof data !== "object" ||
    data === null ||
    !("type" in data) ||
    data.type !== "playground:set-theme" ||
    !("theme" in data)
  ) {
    return
  }

  const next = data.theme
  if (next !== "light" && next !== "dark" && next !== "system") return
  useStore.setState({ theme: next })
  applyTheme(next)
})

if (params.get("static") === "1") {
  const style = document.createElement("style")
  style.textContent =
    "*, *::before, *::after { animation-duration: 0s !important; transition-duration: 0s !important; animation-delay: 0s !important; }"
  document.head.append(style)
}

const root = document.getElementById("root")
if (!root) throw new Error("Root element not found")

function showSetupError(message: string) {
  document.documentElement.dataset.playgroundSetupError = message
  const banner = document.createElement("div")
  banner.className = s.setupError
  banner.textContent = `Setup error: ${message}`
  document.body.append(banner)
}

function runScenarioSetup(options: {
  scenario?: ScenarioDefinition
  stateSetup?: PrototypeState["setup"]
  readyTestId?: string
}) {
  const ctx = createSetupContext(document, window)

  const execute = async () => {
    try {
      if (options.readyTestId) {
        await ctx.waitForTestId(options.readyTestId, 2_500).catch(() => null)
      } else {
        await ctx.sleep(250)
      }
      await document.fonts.ready

      const setup = options.scenario?.setup ?? options.stateSetup
      if (setup) await setup(ctx)

      await ctx.sleep(40)
    } catch (error) {
      showSetupError(error instanceof Error ? error.message : String(error))
    } finally {
      document.documentElement.dataset.playgroundReady = "true"
    }
  }

  void execute()
}

const scenarioId = params.get("scenario")
const scenario = scenarioId ? getScenario(scenarioId) : undefined

if (scenario) {
  useStore.setState({
    collapsedModelProviderIds: [],
    favoriteModelIds: [],
    lastSelectedWorkspaceId: "w1",
    ...scenario.store,
    theme,
  })

  if (scenario.kind === "report") {
    const reportParams = new URLSearchParams({
      chatId: "chat-1",
      contextWindow: "200000",
      model: "Claude Opus 5.5",
      providerId: "provider-1",
      section: scenario.reportSection ?? "overview",
      workspaceId: "ws-1",
    })
    window.history.replaceState(
      null,
      "",
      `${window.location.pathname}?${reportParams.toString()}`,
    )
  } else {
    const hash = scenario.route ?? "/"
    window.history.replaceState(
      null,
      "",
      `${window.location.pathname}${window.location.search}#${hash}`,
    )
  }

  const reportChatOverrides =
    scenario.kind === "report"
      ? { chatGetByWorkspace: () => Promise.resolve([makeFixtureChat()]) }
      : {}

  const { client } = createMockClient({
    overrides: { ...reportChatOverrides, ...scenario.overrides },
    pending: scenario.pending,
    seed: scenario.seed,
  })

  if (scenario.kind === "report") {
    mountContextReport(root, { client })
  } else {
    mountApp(root, { client })
  }

  runScenarioSetup({ readyTestId: scenario.readyTestId, scenario })
} else {
  const protoId = params.get("proto") ?? ""
  const variantId = params.get("variant") ?? ""
  const stateId = params.get("state") ?? ""
  const prototype = getPrototype(protoId)
  const variant =
    prototype?.variants.find((item) => item.id === variantId) ??
    prototype?.variants[0]
  const state =
    prototype?.states.find((item) => item.id === stateId) ??
    prototype?.states[0]

  if (prototype && variant && state) {
    const { client } = createMockClient({})

    root.classList.add(s.prototypeFill)
    createRoot(root).render(
      <StrictMode>
        <PrototypeHost client={client} stateId={state.id} variant={variant} />
      </StrictMode>,
    )

    runScenarioSetup({ readyTestId: undefined, stateSetup: state.setup })
  } else {
    const available = scenarios.map((item) => item.id).join(", ")
    root.textContent = `Unknown scenario or prototype. Available scenarios: ${available}`
    document.documentElement.dataset.playgroundReady = "true"
  }
}
