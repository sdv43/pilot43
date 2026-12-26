import type { Skill } from "@pilot43/protocol"

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"

import { useApiClient } from "../app/components/ApiClientProvider/context"

export const skillGetQueryKey = ["skillGet"] as const

export function useSkillGet() {
  const apiClient = useApiClient()

  return useQuery({
    queryFn: () => apiClient.skillGet(),
    queryKey: skillGetQueryKey,
  })
}

export function useSkillCreate() {
  const apiClient = useApiClient()
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (skill: Pick<Skill, "description" | "instructions" | "name">) =>
      apiClient.skillCreate(skill),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: skillGetQueryKey })
    },
  })
}

export function useSkillUpdate() {
  const apiClient = useApiClient()
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (skill: Skill) => apiClient.skillUpdate(skill),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: skillGetQueryKey })
    },
  })
}

export function useSkillDelete() {
  const apiClient = useApiClient()
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (id: Skill["id"]) => apiClient.skillDelete(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: skillGetQueryKey })
      void queryClient.invalidateQueries({ queryKey: ["workspaceGet"] })
    },
  })
}
