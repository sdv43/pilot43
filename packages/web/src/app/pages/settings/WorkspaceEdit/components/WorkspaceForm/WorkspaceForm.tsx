import { workspaceSystemPromptMaxLength } from "@pilot43/protocol"
import { ServerIcon, SparklesIcon, TrashIcon } from "lucide-react"
import { type FormEvent, useState } from "react"
import { useNavigate, useOutletContext } from "react-router"

import { useSkillGet } from "../../../../../../queries/skill"
import {
  useWorkspaceCreate,
  useWorkspaceUpdate,
} from "../../../../../../queries/workspace"
import { paths } from "../../../../../../shared/routes"
import { Button } from "../../../../../components/Button"
import { Card } from "../../../../../components/Card"
import { Field } from "../../../../../components/Field"
import { Input } from "../../../../../components/Input"
import { SettingsRow } from "../../../../../components/SettingsRow"
import { SettingsSubpage } from "../../../../../components/SettingsSubpage"
import { Textarea } from "../../../../../components/Textarea"
import { toast } from "../../../../../components/ToastProvider"
import { WorkspaceAvatar } from "../../../../../components/WorkspaceAvatar"
import { DeleteWorkspaceDialog } from "../../../WorkspacesSettings/components/DeleteWorkspaceDialog"
import { type WorkspaceEditContextValue } from "../../types"
import { getMcpSummary, getSkillSummary } from "../../utils"
import { ColorPicker } from "../ColorPicker"
import s from "./WorkspaceForm.module.css"

/** Index subpage of `WorkspaceEdit`: workspace identity, prompt and summaries. */
export function WorkspaceForm() {
  const navigate = useNavigate()
  const { draft, servers, update, workspace } =
    useOutletContext<WorkspaceEditContextValue>()
  const backTo = paths.settings("workspaces")
  const [nameError, setNameError] = useState<null | string>(null)
  const [isDeleteOpen, setIsDeleteOpen] = useState(false)
  const { data: skills = [] } = useSkillGet()
  const { isPending: isCreating, mutate: createWorkspace } =
    useWorkspaceCreate()
  const { isPending: isUpdating, mutate: updateWorkspace } =
    useWorkspaceUpdate()

  const skillSummary = getSkillSummary(skills, draft.skills)
  const mcpSummary = getMcpSummary(servers, draft)

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    const name = draft.name.trim()

    if (!name) {
      setNameError("Workspace name is required")
      return
    }

    const options = {
      onError: (error: Error) => {
        toast(`Failed to save workspace: ${error.message}`, "error")
      },
      onSuccess: () => void navigate(backTo),
    }

    if (workspace) {
      updateWorkspace({ ...workspace, ...draft, name }, options)
    } else {
      createWorkspace({ ...draft, name }, options)
    }
  }

  return (
    <>
      <SettingsSubpage
        backTo={backTo}
        footer={
          <>
            {workspace ? (
              <Button
                icon={<TrashIcon />}
                variant="danger-ghost"
                onClick={() => setIsDeleteOpen(true)}
              >
                Delete
              </Button>
            ) : null}
            <span className={s.spacer} />
            <Button variant="secondary" onClick={() => void navigate(backTo)}>
              Cancel
            </Button>
            <Button
              data-testid="workspace-save"
              disabled={isCreating || isUpdating}
              type="submit"
            >
              {workspace ? "Save changes" : "Create workspace"}
            </Button>
          </>
        }
        title={workspace ? "Edit workspace" : "New workspace"}
        onSubmit={handleSubmit}
      >
        <div className={s.identity}>
          <WorkspaceAvatar
            className={s.avatar}
            size="large"
            workspace={{ color: draft.color, name: draft.name || "?" }}
          />
          <Field className={s.name} error={nameError} label="Name">
            {(control) => (
              <Input
                {...control}
                autoFocus={!workspace}
                data-testid="workspace-name-input"
                value={draft.name}
                onChange={(event) => {
                  setNameError(null)
                  update({ name: event.target.value })
                }}
              />
            )}
          </Field>
        </div>

        <div className={s.group}>
          <span className={s.label}>Color</span>
          <ColorPicker
            value={draft.color}
            onChange={(color) => update({ color })}
          />
        </div>

        <Field
          label="System prompt"
          labelAction={
            <span className={s.counter}>
              {draft.systemPrompt.length.toLocaleString("en-US")} /{" "}
              {workspaceSystemPromptMaxLength.toLocaleString("en-US")}
            </span>
          }
        >
          {(control) => (
            <Textarea
              {...control}
              data-testid="workspace-system-prompt"
              maxLength={workspaceSystemPromptMaxLength}
              placeholder="Instructions added to every chat in this workspace"
              value={draft.systemPrompt}
              onChange={(event) => update({ systemPrompt: event.target.value })}
            />
          )}
        </Field>

        <div className={s.group} data-testid="workspace-skills-section">
          <span className={s.label}>Skills</span>
          <Card>
            <SettingsRow
              data-testid="workspace-skills-row"
              description={
                <span className={s.summaryDetail}>{skillSummary.detail}</span>
              }
              leading={
                <span aria-hidden="true" className={s.rowIcon}>
                  <SparklesIcon />
                </span>
              }
              title={skillSummary.status}
              onClick={() =>
                void navigate(paths.settingsWorkspaceSkills(workspace?.id))
              }
            />
          </Card>
        </div>

        <div className={s.group} data-testid="workspace-mcp-section">
          <span className={s.label}>MCP servers & tools</span>
          <Card>
            <SettingsRow
              data-testid="workspace-mcp-row"
              description={
                <span className={s.summaryDetail}>{mcpSummary.detail}</span>
              }
              leading={
                <span aria-hidden="true" className={s.rowIcon}>
                  <ServerIcon />
                </span>
              }
              title={mcpSummary.status}
              onClick={() =>
                void navigate(paths.settingsWorkspaceMcp(workspace?.id))
              }
            />
          </Card>
        </div>
      </SettingsSubpage>
      <DeleteWorkspaceDialog
        workspace={isDeleteOpen ? (workspace ?? null) : null}
        onClose={() => setIsDeleteOpen(false)}
        onDeleted={() => void navigate(backTo)}
      />
    </>
  )
}
