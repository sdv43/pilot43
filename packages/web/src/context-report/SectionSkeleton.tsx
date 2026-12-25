import s from "./report.module.css"

const sideRowWidths = [104, 96, 120, 112, 126, 118, 70, 122]
const mainLeftWidths = [150, 130, 160, 144, 90, 152, 110]

export function SidebarSkeleton() {
  return (
    <div aria-hidden="true" className={s.sidebar}>
      <div className={s.skeletonSideList}>
        <span className={s.skeletonBar} style={{ width: 90, height: 10 }} />
        <span className={s.skeletonBar} style={{ width: 130, height: 12 }} />
        {sideRowWidths.map((width) => (
          <div key={width} className={s.skeletonRow}>
            <span className={s.skeletonBar} style={{ width, height: 12 }} />
            <span className={s.skeletonBar} style={{ width: 28, height: 12 }} />
          </div>
        ))}
      </div>
    </div>
  )
}

export function MainSkeleton() {
  return (
    <div
      aria-busy="true"
      className={s.mainSkeleton}
      data-testid="main-skeleton"
    >
      <span className={s.skeletonBar} style={{ width: 90, height: 10 }} />
      <span className={s.skeletonBar} style={{ width: 220, height: 22 }} />
      <span className={s.skeletonBar} style={{ width: "100%", height: 12 }} />

      <div className={s.skeletonTableCard}>
        {mainLeftWidths.map((width) => (
          <div key={width} className={s.skeletonTableRow}>
            <span className={s.skeletonBar} style={{ width, height: 12 }} />
            <span className={s.skeletonBarMid} />
            <span className={s.skeletonBar} style={{ width: 44, height: 12 }} />
          </div>
        ))}
      </div>
    </div>
  )
}
