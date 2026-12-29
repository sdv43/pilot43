import { Outlet } from "react-router"

import s from "./App.module.css"
import { Sidebar } from "./Sidebar"

export function SidebarLayout() {
  return (
    <div className={s.shell}>
      <Sidebar />
      <div className={s.outlet}>
        <Outlet />
      </div>
    </div>
  )
}
