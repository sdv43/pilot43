import s from "./Foundations.module.css"

const colorTokens = [
  {
    group: "Поверхности",
    tokens: ["--bg-canvas", "--bg-subtle", "--bg-muted", "--bg-elevated"],
  },
  { group: "Границы", tokens: ["--border-default", "--border-strong"] },
  {
    group: "Текст",
    tokens: [
      "--text-primary",
      "--text-secondary",
      "--text-tertiary",
      "--text-on-accent",
    ],
  },
  {
    group: "Акцент",
    tokens: [
      "--accent-default",
      "--accent-hover",
      "--accent-subtle",
      "--accent-text",
    ],
  },
  {
    group: "Статусы",
    tokens: [
      "--success-default",
      "--success-subtle",
      "--success-text",
      "--warning-default",
      "--warning-subtle",
      "--warning-text",
      "--danger-default",
      "--danger-subtle",
      "--danger-text",
      "--info-default",
      "--info-subtle",
    ],
  },
]

const fontTokens = [
  { label: "Title · 16/24", token: "--font-title" },
  { label: "Heading · 14/20", token: "--font-heading" },
  { label: "Body · 13/20", token: "--font-body" },
  { label: "Body Medium · 13/20", token: "--font-body-medium" },
  { label: "Caption · 12/16", token: "--font-caption" },
  { label: "Caption Medium · 12/16", token: "--font-caption-medium" },
  { label: "Overline · 11/16", token: "--font-overline" },
  { label: "Code · 12/18", token: "--font-code" },
]

const spaces = [
  "--space-2",
  "--space-4",
  "--space-6",
  "--space-8",
  "--space-10",
  "--space-12",
  "--space-16",
  "--space-20",
  "--space-24",
  "--space-32",
]
const radii = [
  "--radius-sm",
  "--radius-md",
  "--radius-lg",
  "--radius-xl",
  "--radius-full",
]
const shadows = [
  "--shadow-xs",
  "--shadow-input",
  "--shadow-menu",
  "--shadow-menu-up",
  "--shadow-dialog",
]

export function Foundations() {
  return (
    <div className={s.wrap}>
      {colorTokens.map((group) => (
        <section key={group.group} className={s.block}>
          <h3 className={s.h3}>{group.group}</h3>
          <div className={s.swatchGrid}>
            {group.tokens.map((token) => (
              <div key={token} className={s.swatchCard}>
                <div
                  className={s.swatch}
                  style={{ backgroundColor: `var(${token})` }}
                />
                <code className={s.tokenName}>{token}</code>
              </div>
            ))}
          </div>
        </section>
      ))}

      <section className={s.block}>
        <h3 className={s.h3}>Типографика</h3>
        <div className={s.fontList}>
          {fontTokens.map((item) => (
            <div key={item.token} className={s.fontRow}>
              <span style={{ font: `var(${item.token})` }}>
                Pilot43 — дизайн без Figma
              </span>
              <code className={s.tokenName}>{item.token}</code>
            </div>
          ))}
        </div>
      </section>

      <div className={s.threeCol}>
        <section className={s.block}>
          <h3 className={s.h3}>Отступы</h3>
          <div className={s.spaceList}>
            {spaces.map((token) => (
              <div key={token} className={s.spaceRow}>
                <code className={s.tokenName}>{token}</code>
                <div
                  className={s.spaceBar}
                  style={{ width: `var(${token})` }}
                />
              </div>
            ))}
          </div>
        </section>

        <section className={s.block}>
          <h3 className={s.h3}>Радиусы</h3>
          <div className={s.radiusRow}>
            {radii.map((token) => (
              <div key={token} className={s.radiusItem}>
                <div
                  className={s.radiusBox}
                  style={{ borderRadius: `var(${token})` }}
                />
                <code className={s.tokenName}>
                  {token.replace("--radius-", "")}
                </code>
              </div>
            ))}
          </div>
        </section>

        <section className={s.block}>
          <h3 className={s.h3}>Тени</h3>
          <div className={s.shadowRow}>
            {shadows.map((token) => (
              <div key={token} className={s.shadowItem}>
                <div
                  className={s.shadowBox}
                  style={{ boxShadow: `var(${token})` }}
                />
                <code className={s.tokenName}>
                  {token.replace("--shadow-", "")}
                </code>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  )
}
