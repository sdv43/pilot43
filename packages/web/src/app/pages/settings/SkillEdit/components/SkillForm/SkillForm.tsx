import {
  parseSkillMarkdown,
  skillDescriptionMaxLength,
  skillDuplicateNameError,
  skillNameHelper,
  skillNameMaxLength,
} from "@pilot43/protocol"
import { countWorkspacesUsingSkill } from "@pilot43/protocol"
import { CircleAlertIcon, TrashIcon, UploadIcon } from "lucide-react"
import { type ChangeEvent, type FormEvent, useRef, useState } from "react"
import { useNavigate } from "react-router"

import {
  useSkillCreate,
  useSkillDelete,
  useSkillUpdate,
} from "../../../../../../queries/skill"
import { useWorkspaceGet } from "../../../../../../queries/workspace"
import { paths } from "../../../../../../shared/routes"
import { Button } from "../../../../../components/Button"
import { ConfirmDialog } from "../../../../../components/ConfirmDialog"
import { Field } from "../../../../../components/Field"
import { Input } from "../../../../../components/Input"
import { SettingsSubpage } from "../../../../../components/SettingsSubpage"
import { Textarea } from "../../../../../components/Textarea"
import { toast } from "../../../../../components/ToastProvider"
import { type SkillFormErrors } from "../../types"
import { hasSkillFormErrors, validateSkillDraft } from "../../utils"
import s from "./SkillForm.module.css"
import { type SkillFormProps } from "./types"

const descriptionHelper =
  "The model reads this to decide when to use the skill."
const instructionsHelper = "Markdown. Loaded only when the skill is used."
const instructionsPlaceholder = "# Steps\n\n1. …"

/** Add/Edit form for user skills, with SKILL.md import and delete confirmation. */
export function SkillForm({ allSkills, skill }: SkillFormProps) {
  const navigate = useNavigate()
  const backTo = paths.settings("skills")
  const [name, setName] = useState(skill?.name ?? "")
  const [description, setDescription] = useState(skill?.description ?? "")
  const [instructions, setInstructions] = useState(skill?.instructions ?? "")
  const [errors, setErrors] = useState<SkillFormErrors>({})
  const [importError, setImportError] = useState<null | {
    fileName: string
    reason: string
  }>(null)
  const [isDeleteOpen, setIsDeleteOpen] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const { isPending: isCreating, mutate: createSkill } = useSkillCreate()
  const { isPending: isUpdating, mutate: updateSkill } = useSkillUpdate()
  const { isPending: isDeleting, mutate: deleteSkill } = useSkillDelete()
  const { data: workspaces = [] } = useWorkspaceGet()

  const workspacesUsingCount = skill
    ? countWorkspacesUsingSkill(workspaces, skill.id)
    : 0

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    const draft = { description, instructions, name }
    const nextErrors = validateSkillDraft(draft, allSkills, skill?.id)
    setErrors(nextErrors)
    if (hasSkillFormErrors(nextErrors)) {
      return
    }

    const options = {
      onError: (error: Error) => {
        if (error.message === skillDuplicateNameError) {
          setErrors((current) => ({
            ...current,
            name: skillDuplicateNameError,
          }))
          return
        }
        toast(`Failed to save skill: ${error.message}`, "error")
      },
      onSuccess: () => void navigate(backTo),
    }

    if (skill) {
      updateSkill({ ...skill, ...draft }, options)
    } else {
      createSkill(draft, options)
    }
  }

  async function handleImportFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ""
    if (!file) {
      return
    }

    try {
      const text = await file.text()
      const parsed = parseSkillMarkdown(text)
      if (!parsed.ok) {
        setImportError({ fileName: file.name, reason: parsed.reason })
        return
      }

      setName(parsed.value.name)
      setDescription(parsed.value.description)
      setInstructions(parsed.value.instructions)
      setErrors({})
      setImportError(null)
    } catch {
      setImportError({
        fileName: file.name,
        reason:
          "Read the file again or choose another .md file, then import again.",
      })
    }
  }

  return (
    <>
      <SettingsSubpage
        backTo={backTo}
        footer={
          <>
            {skill ? (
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
              data-testid="skill-save"
              disabled={isCreating || isUpdating}
              type="submit"
            >
              {skill ? "Save changes" : "Add skill"}
            </Button>
          </>
        }
        title={skill ? "Edit skill" : "Add skill"}
        onSubmit={handleSubmit}
      >
        {skill ? null : (
          <>
            <Button
              className={s.importButton}
              data-testid="import-skill-md"
              icon={<UploadIcon />}
              variant="secondary"
              onClick={() => fileInputRef.current?.click()}
            >
              Import from SKILL.md
            </Button>
            <input
              ref={fileInputRef}
              accept=".md,text/markdown,text/plain"
              aria-label="Import SKILL.md file"
              className={s.hiddenInput}
              data-testid="skill-file-input"
              type="file"
              onChange={(event) => void handleImportFile(event)}
            />
            {importError ? (
              <div
                className={s.importError}
                data-testid="skill-import-error"
                role="alert"
              >
                <CircleAlertIcon
                  aria-hidden="true"
                  className={s.importErrorIcon}
                />
                <div className={s.importErrorText}>
                  <div className={s.importErrorTitle}>
                    Couldn’t import {importError.fileName}
                  </div>
                  <div className={s.importErrorDetail}>
                    {importError.reason}
                  </div>
                </div>
              </div>
            ) : null}
          </>
        )}

        <Field error={errors.name} helper={skillNameHelper} label="Name">
          {(control) => (
            <Input
              {...control}
              autoFocus={!skill}
              data-testid="skill-name-input"
              maxLength={skillNameMaxLength}
              placeholder="e.g. release-notes"
              value={name}
              onChange={(event) => {
                setErrors((current) => ({ ...current, name: undefined }))
                setName(event.target.value)
              }}
            />
          )}
        </Field>

        <Field
          error={errors.description}
          helper={descriptionHelper}
          label="Description"
          labelAction={
            <span className={s.counter}>
              {description.length.toLocaleString("en-US")} /{" "}
              {skillDescriptionMaxLength.toLocaleString("en-US")}
            </span>
          }
        >
          {(control) => (
            <Textarea
              {...control}
              className={s.description}
              data-testid="skill-description-input"
              maxLength={skillDescriptionMaxLength}
              placeholder="What the skill does and when to use it"
              value={description}
              onChange={(event) => {
                setErrors((current) => ({
                  ...current,
                  description: undefined,
                }))
                setDescription(event.target.value)
              }}
            />
          )}
        </Field>

        <Field
          error={errors.instructions}
          helper={instructionsHelper}
          label="Instructions"
        >
          {(control) => (
            <Textarea
              {...control}
              mono
              className={s.instructions}
              data-testid="skill-instructions-input"
              placeholder={instructionsPlaceholder}
              value={instructions}
              onChange={(event) => {
                setErrors((current) => ({
                  ...current,
                  instructions: undefined,
                }))
                setInstructions(event.target.value)
              }}
            />
          )}
        </Field>
      </SettingsSubpage>

      <ConfirmDialog
        confirmLabel="Delete skill"
        isPending={isDeleting}
        open={isDeleteOpen && Boolean(skill)}
        title={`Delete “${skill?.name ?? ""}”?`}
        onConfirm={() =>
          skill &&
          deleteSkill(skill.id, {
            onError: (error) => {
              toast(`Failed to delete skill: ${error.message}`, "error")
            },
            onSuccess: () => {
              setIsDeleteOpen(false)
              void navigate(backTo)
            },
          })
        }
        onOpenChange={(open) => !open && setIsDeleteOpen(false)}
      >
        <p>
          {workspacesUsingCount === 0
            ? "This skill isn’t enabled in any workspace right now."
            : `The skill is removed from the ${workspacesUsingCount} ${workspacesUsingCount === 1 ? "workspace that uses" : "workspaces that use"} it.`}{" "}
          Chats keep their history. This can’t be undone.
        </p>
      </ConfirmDialog>
    </>
  )
}
