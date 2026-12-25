import { mountContextReport } from "@pilot43/web"

import { createChromeApiClient } from "../sidepanel/chrome-api-client"

const root = document.getElementById("root")

if (!root) {
  throw new Error("Root element not found")
}

// Ensure the service worker keeps the offscreen backend document running.
chrome.runtime.connect({ name: "context-report" })

mountContextReport(root, {
  // End-to-end tests may replace the backend with a mocked client.
  client: globalThis.__apiClient ?? createChromeApiClient(),
})
