import type { McpServer, Workspace } from "@pilot43/protocol"

import { Navigate, Outlet, useParams } from "react-router"

import { useMcpServerGet } from "../../../../queries/mcpServer"
import { useWorkspaceGet } from "../../../../queries/workspace"
import { paths } from "../../../../shared/routes"
import { useWorkspaceDraft } from "./hooks/useWorkspaceDraft"
import { type WorkspaceEditContextValue } from "./types"

/**
 * `/settings/workspaces/new` and `/settings/workspaces/:workspaceId`.
 * Holds the shared workspace draft for the form and its Skills / MCP subpages.
 */
export function WorkspaceEdit() {
  const { workspaceId } = useParams()
  const { data: workspaces } = useWorkspaceGet()
  const { data: servers } = useMcpServerGet()
  const isNew = !workspaceId
  const workspace = workspaces?.find((item) => item.id === workspaceId)

  if (!workspaces || !servers) {
    return null
  }

  if (!isNew && !workspace) {
    return <Navigate replace to={paths.settings("workspaces")} />
  }

  return (
    <WorkspaceDraftOutlet
      key={workspace?.id ?? "new"}
      servers={servers}
      workspace={workspace}
    />
  )
}

function WorkspaceDraftOutlet({
  servers,
  workspace,
}: {
  servers: McpServer[]
  workspace: undefined | Workspace
}) {
  const { draft, update } = useWorkspaceDraft(workspace, servers)
  const context: WorkspaceEditContextValue = {
    draft,
    servers,
    update,
    workspace,
  }

  return <Outlet context={context} />
}
