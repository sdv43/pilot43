import type { McpServer, Workspace } from "@pilot43/protocol"

/** Editable fields of a workspace, shared across its settings subpages. */
export type WorkspaceDraft = Required<
  Pick<
    Workspace,
    | "color"
    | "mcpServers"
    | "name"
    | "skills"
    | "systemPrompt"
    | "toolPermissions"
  >
>

/** Value passed through `<Outlet context>` of `WorkspaceEdit` to its subpages. */
export interface WorkspaceEditContextValue {
  draft: WorkspaceDraft
  servers: McpServer[]
  update: (patch: Partial<WorkspaceDraft>) => void
  workspace: undefined | Workspace
}
