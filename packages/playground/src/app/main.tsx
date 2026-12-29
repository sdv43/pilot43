import "@pilot43/web/styles.css"
import { StrictMode } from "react"
import { createRoot } from "react-dom/client"
import { HashRouter } from "react-router"

import { App } from "./App"
import { initShellTheme } from "./theme"

initShellTheme()
document.documentElement.dataset.playgroundShell = "true"

const root = document.getElementById("root")
if (!root) throw new Error("Root element not found")

createRoot(root).render(
  <StrictMode>
    <HashRouter>
      <App />
    </HashRouter>
  </StrictMode>,
)
