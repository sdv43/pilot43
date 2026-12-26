import type {
  McpServer,
  Skill,
  Workspace,
  WorkspaceSkillSelection,
  WorkspaceToolPermissions,
} from "@pilot43/protocol"

import {
  defaultBuiltinToolPermission,
  defaultMcpToolPermission,
  getToolPermissionGroup,
  getWorkspaceSkillSelection,
  isSkillEnabledInSelection,
} from "@pilot43/protocol"

import type { WorkspaceDraft } from "./types"

export function createWorkspaceDraft(
  workspace: undefined | Workspace,
  servers: McpServer[],
): WorkspaceDraft {
  return {
    color: workspace?.color ?? "violet",
    // Workspaces without the setting allow every server.
    mcpServers: workspace?.mcpServers ?? servers.map((server) => server.name),
    name: workspace?.name ?? "",
    skills: getWorkspaceSkillSelection(workspace),
    systemPrompt: workspace?.systemPrompt ?? "",
    toolPermissions: workspace?.toolPermissions ?? {},
  }
}

/** Strips the `mcp__<server>__` prefix from an MCP tool name. */
export function getToolDisplayName(toolName: string, server?: string) {
  const prefix = server ? `mcp__${server}__` : ""

  return prefix && toolName.startsWith(prefix)
    ? toolName.slice(prefix.length)
    : toolName
}

export function getSkillSummary(
  skills: readonly Skill[],
  selection: WorkspaceSkillSelection,
): { detail: string; status: string } {
  const enabled = skills.filter((skill) =>
    isSkillEnabledInSelection(selection, skill.id),
  )
  const preview = enabled
    .slice(0, 3)
    .map((skill) => skill.name)
    .join(", ")

  return {
    detail:
      enabled.length === 0
        ? "None enabled"
        : `${preview}${enabled.length > 3 ? ", …" : ""}`,
    status: `${enabled.length} of ${skills.length} skills on`,
  }
}

export function getMcpSummary(
  servers: readonly McpServer[],
  draft: Pick<WorkspaceDraft, "mcpServers" | "toolPermissions">,
): { detail: string; status: string } {
  const serversOn = servers.filter((server) =>
    draft.mcpServers.includes(server.name),
  ).length
  const customCount = countCustomToolPermissions(draft.toolPermissions)

  return {
    detail:
      customCount > 0
        ? `Built-in tools · ${customCount} custom ${customCount === 1 ? "permission" : "permissions"}`
        : "Built-in tools · default permissions",
    status: `${serversOn} of ${servers.length} servers on`,
  }
}

/** Counts per-tool overrides plus non-default group levels. */
export function countCustomToolPermissions(
  permissions: undefined | WorkspaceToolPermissions,
): number {
  if (!permissions) {
    return 0
  }

  const builtin = getToolPermissionGroup(permissions, { type: "builtin" })
  let count =
    Object.keys(builtin.tools).length +
    (builtin.level !== defaultBuiltinToolPermission ? 1 : 0)

  for (const [serverName, group] of Object.entries(permissions.mcp ?? {})) {
    if (!group) {
      continue
    }
    const normalized = getToolPermissionGroup(permissions, {
      server: serverName,
      type: "mcp",
    })
    count +=
      Object.keys(normalized.tools).length +
      (normalized.level !== defaultMcpToolPermission ? 1 : 0)
  }

  return count
}
