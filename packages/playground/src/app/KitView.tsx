import type { ReactNode } from "react"

import {
  Badge,
  Button,
  Card,
  Checkbox,
  Dialog,
  Field,
  IconButton,
  Input,
  Loader,
  Radio,
  SectionHeader,
  SegmentedControl,
  Select,
  Spoiler,
  TagInput,
  Textarea,
  Toggle,
} from "@pilot43/web/components"
import { PlusIcon, SearchIcon, Trash2Icon } from "lucide-react"
import { useState } from "react"

import { Foundations } from "./Foundations"
import s from "./KitView.module.css"
import { effectiveShellTheme, useShellTheme } from "./theme"

type KitSection = "components" | "foundations"

export function KitView() {
  const shellTheme = useShellTheme()
  const [section, setSection] = useState<KitSection>("components")
  const [themeOverride, setThemeOverride] = useState<"dark" | "light" | null>(
    null,
  )
  const theme = themeOverride ?? effectiveShellTheme(shellTheme)

  return (
    <div className={s.page}>
      <header className={s.topBar}>
        <div>
          <h1 className={s.h1}>UI Kit и дизайн-токены</h1>
          <p className={s.subtitle}>
            Компоненты из `packages/web/src/app/components` — единая библиотека
            для дашборда, прототипов и расширения.
          </p>
        </div>
        <div className={s.topControls}>
          <SegmentedControl
            aria-label="Раздел UI Kit"
            options={[
              { label: "Компоненты", value: "components" },
              { label: "Токены", value: "foundations" },
            ]}
            value={section}
            onChange={setSection}
          />
          <SegmentedControl
            aria-label="Тема UI Kit"
            options={[
              { label: "Light", value: "light" },
              { label: "Dark", value: "dark" },
            ]}
            value={theme}
            onChange={setThemeOverride}
          />
        </div>
      </header>

      <div className={s.content} style={{ colorScheme: theme }}>
        {section === "foundations" ? (
          <Foundations />
        ) : (
          <div className={s.sections}>
            <section className={s.section} id="buttons">
              <SectionHeader title="Button" />
              <div className={s.board}>
                <Row title="Variants">
                  <Button variant="primary">Primary</Button>
                  <Button variant="secondary">Secondary</Button>
                  <Button variant="ghost">Ghost</Button>
                  <Button variant="danger">Danger</Button>
                  <Button variant="danger-ghost">Danger ghost</Button>
                </Row>
                <Row title="Sizes & icons">
                  <Button icon={<PlusIcon size={14} />} size="default">
                    New skill
                  </Button>
                  <Button icon={<PlusIcon size={12} />} size="small">
                    Small
                  </Button>
                  <Button loading size="small" variant="secondary">
                    Saving
                  </Button>
                  <Button disabled size="small" variant="primary">
                    Disabled
                  </Button>
                </Row>
              </div>

              <SectionHeader title="IconButton & Badge & Loader" />
              <div className={s.board}>
                <Row title="IconButton">
                  <IconButton
                    aria-label="Search accent"
                    icon={<SearchIcon size={14} />}
                    variant="accent"
                  />
                  <IconButton
                    aria-label="Search outline"
                    icon={<SearchIcon size={14} />}
                    variant="outline"
                  />
                  <IconButton
                    aria-label="Search ghost"
                    icon={<SearchIcon size={14} />}
                    variant="ghost"
                  />
                  <IconButton
                    aria-label="Delete subtle"
                    icon={<Trash2Icon size={14} />}
                    variant="subtle"
                  />
                  <IconButton
                    disabled
                    aria-label="Disabled"
                    icon={<SearchIcon size={14} />}
                  />
                </Row>
                <Row title="Badge tones">
                  <Badge tone="neutral">Neutral</Badge>
                  <Badge tone="accent">Accent</Badge>
                  <Badge dot tone="success">
                    Success
                  </Badge>
                  <Badge dot tone="warning">
                    Warning
                  </Badge>
                  <Badge dot tone="danger">
                    Danger
                  </Badge>
                  <Badge tone="info">Info</Badge>
                </Row>
                <Row title="Loader">
                  <Loader size={16} />
                  <Loader size={20} />
                  <Loader size={28} />
                </Row>
              </div>
            </section>

            <section className={s.section}>
              <SectionHeader title="Inputs & Fields" />
              <div className={s.formGrid}>
                <Field
                  helper="Helper text under the control."
                  label="Default field"
                >
                  {(control) => (
                    <Input {...control} placeholder="Type a name…" />
                  )}
                </Field>
                <Field
                  error="Name must be kebab-case (lowercase letters and hyphens)."
                  label="Field with error"
                >
                  {(control) => (
                    <Input {...control} invalid defaultValue="Release Notes!" />
                  )}
                </Field>
                <Field label="Disabled input">
                  {(control) => (
                    <Input {...control} disabled value="Read-only value" />
                  )}
                </Field>
                <Field label="Search variant">
                  {(control) => (
                    <Input
                      {...control}
                      placeholder="Search…"
                      variant="search"
                    />
                  )}
                </Field>
                <Field label="Select (field)">
                  {(control) => (
                    <Select
                      {...control}
                      options={[
                        { label: "System default", value: "system" },
                        { label: "Light", value: "light" },
                        { label: "Dark", value: "dark" },
                      ]}
                    />
                  )}
                </Field>
                <Field label="Select (chip)">
                  {() => (
                    <Select
                      aria-label="Chip select"
                      options={[
                        { label: "Allow", value: "allow" },
                        { label: "Ask", value: "ask" },
                        { label: "Disabled", value: "disabled" },
                      ]}
                      variant="chip"
                    />
                  )}
                </Field>
                <Field label="Textarea">
                  {(control) => (
                    <Textarea
                      {...control}
                      placeholder="Instructions…"
                      rows={3}
                    />
                  )}
                </Field>
                <Field label="Textarea (mono)">
                  {(control) => (
                    <Textarea
                      {...control}
                      mono
                      placeholder="const x = 1"
                      rows={3}
                    />
                  )}
                </Field>
              </div>

              <div className={s.board}>
                <Row title="Checkbox">
                  <Checkbox defaultChecked label="Enabled by default" />
                  <Checkbox indeterminate label="Partially selected" />
                  <Checkbox label="Off" />
                  <Checkbox disabled label="Disabled" />
                </Row>
                <Row title="Radio">
                  <label className={s.inlineLabel}>
                    <Radio defaultChecked name="kit-radio" /> Always allow
                  </label>
                  <label className={s.inlineLabel}>
                    <Radio name="kit-radio" /> Ask every time
                  </label>
                </Row>
                <Row title="Toggle">
                  <Toggle defaultChecked aria-label="Toggle on" />
                  <Toggle aria-label="Toggle off" />
                  <Toggle disabled aria-label="Toggle disabled" />
                </Row>
                <Row title="Interactive controls">
                  <SegmentedDemo />
                  <TagInputDemo />
                </Row>
              </div>
            </section>

            <section className={s.section}>
              <SectionHeader title="Cards, Spoiler, Dialog" />
              <div className={s.board}>
                <div className={s.cardDemo}>
                  <Card>
                    <div className={s.cardRow}>
                      <span>GitHub MCP</span>
                      <Badge dot tone="success">
                        Connected
                      </Badge>
                    </div>
                    <div className={s.cardRow}>
                      <span>Linear MCP</span>
                      <Badge tone="neutral">Off</Badge>
                    </div>
                  </Card>
                </div>
                <div className={s.spoilerDemo}>
                  <Spoiler labelClose="Hide details" labelOpen="Show details">
                    Additional instructions and context for the agent.
                  </Spoiler>
                </div>
                <DialogDemo />
              </div>
            </section>
          </div>
        )}
      </div>
    </div>
  )
}

function Row({ children, title }: { children: ReactNode; title: string }) {
  return (
    <div className={s.row}>
      <span className={s.rowLabel}>{title}</span>
      <div className={s.rowItems}>{children}</div>
    </div>
  )
}

function SegmentedDemo() {
  const [value, setValue] = useState("write")
  return (
    <SegmentedControl
      aria-label="Demo mode"
      options={[
        { label: "Read", value: "read" },
        { label: "Write", value: "write" },
      ]}
      size="compact"
      value={value}
      onChange={setValue}
    />
  )
}

function TagInputDemo() {
  const [tags, setTags] = useState(["github", "pricing"])
  return (
    <div className={s.tagDemo}>
      <TagInput aria-label="Labels" tags={tags} onChange={setTags} />
    </div>
  )
}

function DialogDemo() {
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button variant="secondary" onClick={() => setOpen(true)}>
        Open Dialog
      </Button>
      <Dialog
        footer={
          <>
            <Button variant="ghost" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button onClick={() => setOpen(false)}>Confirm</Button>
          </>
        }
        open={open}
        title="Rename workspace"
        onOpenChange={setOpen}
      >
        <p className={s.dialogText}>
          Dialogs, menus and popovers render natively with the project styles.
        </p>
      </Dialog>
    </>
  )
}
