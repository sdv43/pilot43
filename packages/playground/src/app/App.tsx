import { Navigate, Route, Routes } from "react-router"

import { BoardView } from "./BoardView"
import { CompareView } from "./CompareView"
import { ExplorerView } from "./explore/ExplorerView"
import { FocusView } from "./FocusView"
import { KitView } from "./KitView"
import { SidebarLayout } from "./SidebarLayout"

export function App() {
  return (
    <Routes>
      <Route element={<ExplorerView />} path="/explore" />
      <Route element={<SidebarLayout />}>
        <Route element={<Navigate replace to="/explore" />} path="/" />
        <Route element={<BoardView />} path="/board" />
        <Route element={<FocusView />} path="/focus/:scenarioId" />
        <Route element={<KitView />} path="/kit" />
        <Route element={<CompareView />} path="/prototypes/:prototypeId" />
        <Route element={<Navigate replace to="/explore" />} path="*" />
      </Route>
    </Routes>
  )
}
