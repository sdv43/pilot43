import type {
  ContextReportQuery,
  ContextReportSectionKey,
} from "@pilot43/protocol"

import { keepPreviousData, useQuery } from "@tanstack/react-query"

import { useApiClient } from "../app/components/ApiClientProvider/context"
import { contextReportQueryKeyParts } from "../shared/context-report"

export function useChatContextBreakdownGet(
  query: ContextReportQuery,
  options?: { enabled?: boolean },
) {
  const apiClient = useApiClient()

  return useQuery({
    enabled: options?.enabled ?? true,
    placeholderData: keepPreviousData,
    queryFn: async () => {
      return await apiClient.chatContextBreakdownGet(query)
    },
    queryKey: ["chatContextBreakdownGet", ...contextReportQueryKeyParts(query)],
    retry: false,
    staleTime: 5_000,
    throwOnError: false,
  })
}

export function useChatContextSectionGet<S extends ContextReportSectionKey>(
  query: ContextReportQuery,
  section: S,
  options?: { enabled?: boolean },
) {
  const apiClient = useApiClient()

  return useQuery({
    enabled: options?.enabled ?? true,
    placeholderData: keepPreviousData,
    queryFn: async () => {
      return await apiClient.chatContextSectionGet(query, section)
    },
    queryKey: [
      "chatContextSectionGet",
      section,
      ...contextReportQueryKeyParts(query),
    ],
    retry: false,
    staleTime: 10_000,
    throwOnError: false,
  })
}
