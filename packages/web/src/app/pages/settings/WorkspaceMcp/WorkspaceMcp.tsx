import { WrenchIcon } from "lucide-react"
import { useState } from "react"
import { useNavigate, useOutletContext } from "react-router"

import { useModelToolGet } from "../../../../queries/model"
import { paths } from "../../../../shared/routes"
import { BrandLogo } from "../../../components/BrandLogo"
import { Button } from "../../../components/Button"
import { Card } from "../../../components/Card"
import { SettingsSubpage } from "../../../components/SettingsSubpage"
import { McpPermissionGroup } from "../WorkspaceEdit/components/McpPermissionGroup"
import { PermissionGroup } from "../WorkspaceEdit/components/PermissionGroup"
import { type WorkspaceEditContextValue } from "../WorkspaceEdit/types"
import s from "./WorkspaceMcp.module.css"

/** Subpage of Edit workspace (`mcp` child route): servers and tool permissions. */
export function WorkspaceMcp() {
  const navigate = useNavigate()
  const { draft, servers, update, workspace } =
    useOutletContext<WorkspaceEditContextValue>()
  const backTo = paths.settingsWorkspace(workspace?.id)
  const [local, setLocal] = useState(() => ({
    mcpServers: [...draft.mcpServers],
    toolPermissions: draft.toolPermissions,
  }))
  const { data: tools = [] } = useModelToolGet()
  const builtinTools = tools
    .filter((tool) => !tool.hidden)
    .map((tool) => ({
      description: tool.shortDescription ?? tool.description,
      name: tool.name,
    }))

  return (
    <SettingsSubpage
      backTo={backTo}
      footer={
        <>
          <span className={s.spacer} />
          <Button variant="secondary" onClick={() => void navigate(backTo)}>
            Cancel
          </Button>
          <Button
            data-testid="workspace-mcp-done"
            onClick={() => {
              update({
                mcpServers: local.mcpServers,
                toolPermissions: local.toolPermissions,
              })
              void navigate(backTo)
            }}
          >
            Done
          </Button>
        </>
      }
      title={`MCP & tools · ${draft.name || "New workspace"}`}
    >
      <p className={s.hint}>
        Switch a server off to hide it in this workspace. Ask pauses the chat
        for approval; Disabled hides a tool. Changing a group keeps per-tool
        choices.
      </p>
      <Card>
        <PermissionGroup
          logo={<BrandLogo brand={null} fallback={WrenchIcon} />}
          name="Built-in tools"
          permissions={local.toolPermissions}
          source={{ type: "builtin" }}
          tools={builtinTools}
          onChange={(toolPermissions) =>
            setLocal((current) => ({ ...current, toolPermissions }))
          }
        />
        {servers.map((server) => (
          <McpPermissionGroup
            key={server.name}
            enabled={local.mcpServers.includes(server.name)}
            permissions={local.toolPermissions}
            server={server}
            onChange={(toolPermissions) =>
              setLocal((current) => ({ ...current, toolPermissions }))
            }
            onEnabledChange={(enabled) =>
              setLocal((current) => ({
                ...current,
                mcpServers: enabled
                  ? [...current.mcpServers, server.name]
                  : current.mcpServers.filter((name) => name !== server.name),
              }))
            }
          />
        ))}
      </Card>
      {servers.length === 0 ? (
        <p className={s.hint}>
          No MCP servers yet. Add them in Settings → MCP.
        </p>
      ) : null}
    </SettingsSubpage>
  )
}
