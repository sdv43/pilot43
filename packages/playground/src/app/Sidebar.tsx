import { SegmentedControl } from "@pilot43/web/components"
import {
  CheckIcon,
  CopyIcon,
  LayersIcon,
  LayoutGridIcon,
  ListTreeIcon,
  PuzzleIcon,
} from "lucide-react"
import { useState } from "react"
import { NavLink } from "react-router"

import { prototypes } from "../shared/prototype-registry"
import { scenarios } from "../shared/scenarios"
import { newPrototypePrompt } from "./promptTemplates"
import s from "./Sidebar.module.css"
import { setShellTheme, useShellTheme } from "./theme"

export function Sidebar() {
  const [copied, setCopied] = useState(false)
  const shellTheme = useShellTheme()

  const copyNewPrototypePrompt = () => {
    void navigator.clipboard
      .writeText(newPrototypePrompt())
      .then(() => {
        setCopied(true)
        setTimeout(() => setCopied(false), 2200)
      })
      .catch(() => {})
  }

  return (
    <aside className={s.sidebar}>
      <div className={s.brand}>
        <span className={s.logo}>P43</span>
        <div className={s.brandText}>
          <span className={s.brandName}>Playground</span>
          <span className={s.brandSub}>Pilot43 UI source of truth</span>
        </div>
      </div>

      <nav aria-label="Основная навигация" className={s.nav}>
        <NavLink
          className={({ isActive }) =>
            `${s.navItem} ${isActive ? s.active : ""}`
          }
          to="/explore"
        >
          <ListTreeIcon size={15} />
          <span className={s.navLabel}>Дерево веток</span>
          <span className={s.count}>{scenarios.length}</span>
        </NavLink>
        <NavLink
          className={({ isActive }) =>
            `${s.navItem} ${isActive ? s.active : ""}`
          }
          to="/board"
        >
          <LayoutGridIcon size={15} />
          <span className={s.navLabel}>Плитка экранов</span>
        </NavLink>
        <NavLink
          className={({ isActive }) =>
            `${s.navItem} ${isActive ? s.active : ""}`
          }
          to="/kit"
        >
          <LayersIcon size={15} />
          <span className={s.navLabel}>UI Kit и токены</span>
        </NavLink>
      </nav>

      <div className={s.section}>
        <div className={s.sectionHeader}>
          <span className={s.sectionTitle}>Прототипы фич</span>
          <span className={s.count}>{prototypes.length}</span>
        </div>

        <div className={s.protoList}>
          {prototypes.map((proto) => (
            <NavLink
              key={proto.id}
              className={({ isActive }) =>
                `${s.protoItem} ${isActive ? s.active : ""}`
              }
              to={`/prototypes/${proto.id}`}
            >
              <PuzzleIcon size={14} />
              <span className={s.protoLabel} title={proto.title}>
                {proto.title}
              </span>
              <span className={s.protoBadge}>{proto.variants.length}</span>
            </NavLink>
          ))}
          {prototypes.length === 0 ? (
            <p className={s.hint}>
              Пока нет прототипов. Добавьте папку в `src/prototypes/`.
            </p>
          ) : null}
        </div>

        <button
          className={s.promptBtn}
          type="button"
          onClick={copyNewPrototypePrompt}
        >
          {copied ? <CheckIcon size={13} /> : <CopyIcon size={13} />}
          {copied ? "Промпт скопирован!" : "Промпт: новая фича (3 варианта)"}
        </button>
      </div>

      <div className={s.themeBar}>
        <span className={s.themeLabel}>Тема интерфейса</span>
        <SegmentedControl
          aria-label="Тема интерфейса"
          className={s.themeSwitch}
          options={[
            { label: "Light", value: "light" },
            { label: "Dark", value: "dark" },
            { label: "Авто", value: "system" },
          ]}
          size="compact"
          value={shellTheme}
          onChange={setShellTheme}
        />
      </div>

      <details className={s.rules}>
        <summary className={s.rulesSummary}>Правила прототипирования</summary>
        <ul className={s.rulesList}>
          <li>Компоненты только из `@pilot43/web/components`.</li>
          <li>Стили в CSS Modules, цвета/отступы — `var(--token)`.</li>
          <li>Никаких Tailwind, `chrome.*` и копий кнопок.</li>
          <li>Варианты отличаются UX-подходом, а не цветом.</li>
          <li>Выбранный вариант переносится в `packages/web`.</li>
        </ul>
      </details>
    </aside>
  )
}
