import type { ApiClient } from "@pilot43/protocol"

import {
  ApiClientProvider,
  ErrorBoundary,
  ToastProvider,
} from "@pilot43/web/components"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { useState } from "react"
import { MemoryRouter } from "react-router"

import type { PrototypeVariant } from "../shared/types"

interface PrototypeHostProps {
  client: ApiClient
  variant: PrototypeVariant
  stateId: string
}

export function PrototypeHost({
  client,
  stateId,
  variant,
}: PrototypeHostProps) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: { refetchOnWindowFocus: false, retry: false },
        },
      }),
  )

  const VariantComponent = variant.component

  return (
    <QueryClientProvider client={queryClient}>
      <ApiClientProvider client={client}>
        <MemoryRouter>
          <ErrorBoundary>
            <VariantComponent
              key={`${variant.id}:${stateId}`}
              stateId={stateId}
            />
          </ErrorBoundary>
          <ToastProvider />
        </MemoryRouter>
      </ApiClientProvider>
    </QueryClientProvider>
  )
}
