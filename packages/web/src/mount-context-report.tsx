import type { ApiClient } from "@pilot43/protocol"

import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { StrictMode } from "react"
import { createRoot } from "react-dom/client"

import "./index.css"
import { ApiClientProvider } from "./app/components/ApiClientProvider"
import { ErrorBoundary } from "./app/components/ErrorBoundary"
import { ToastProvider } from "./app/components/ToastProvider"
import { useStore } from "./app/store"
import { ContextReportRoot } from "./context-report/ContextReportRoot"
import { applyTheme } from "./shared/theme"

/** Renders the standalone Context report tab into `root`. */
export function mountContextReport(
  root: HTMLElement,
  { client }: { client: ApiClient },
) {
  applyTheme(useStore.getState().theme)
  useStore.subscribe((state) => {
    applyTheme(state.theme)
  })

  const queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        refetchOnWindowFocus: false,
        retry: false,
        throwOnError: false,
      },
    },
  })

  createRoot(root).render(
    <StrictMode>
      <ErrorBoundary>
        <QueryClientProvider client={queryClient}>
          <ApiClientProvider client={client}>
            <ContextReportRoot />
            <ToastProvider />
          </ApiClientProvider>
        </QueryClientProvider>
      </ErrorBoundary>
    </StrictMode>,
  )
}
