import { createHashRouter, Navigate, type RouteObject } from "react-router"

import { ChatPage } from "./pages/ChatPage"
import { HistoryPage } from "./pages/HistoryPage"
import { IndexRedirect } from "./pages/IndexRedirect"
import { RouteError } from "./pages/RouteError"
import { GeneralSettings } from "./pages/settings/GeneralSettings"
import { McpServerEdit } from "./pages/settings/McpServerEdit"
import { McpSettings } from "./pages/settings/McpSettings"
import { PromptEdit } from "./pages/settings/PromptEdit"
import { PromptsSettings } from "./pages/settings/PromptsSettings"
import { ProviderEdit } from "./pages/settings/ProviderEdit"
import { ProvidersSettings } from "./pages/settings/ProvidersSettings"
import { SkillEdit } from "./pages/settings/SkillEdit"
import { SkillsSettings } from "./pages/settings/SkillsSettings"
import { WorkspaceEdit } from "./pages/settings/WorkspaceEdit"
import { WorkspaceForm } from "./pages/settings/WorkspaceEdit/components/WorkspaceForm"
import { WorkspaceMcp } from "./pages/settings/WorkspaceMcp"
import { WorkspaceSkills } from "./pages/settings/WorkspaceSkills"
import { WorkspacesSettings } from "./pages/settings/WorkspacesSettings"
import { SettingsLayout } from "./pages/SettingsLayout"
import { WelcomePage } from "./pages/WelcomePage"

export function createAppRouter() {
  return createHashRouter([
    {
      children: routes,
      errorElement: <RouteError />,
    },
  ])
}

const workspaceEditChildren: RouteObject[] = [
  { element: <WorkspaceForm />, index: true },
  { element: <WorkspaceSkills />, path: "skills" },
  { element: <WorkspaceMcp />, path: "mcp" },
]

const routes: RouteObject[] = [
  { element: <IndexRedirect />, path: "/" },
  { element: <WelcomePage />, path: "/welcome" },
  { element: <ChatPage />, path: "/w/:workspaceId" },
  { element: <ChatPage />, path: "/w/:workspaceId/c/:chatId" },
  { element: <HistoryPage />, path: "/w/:workspaceId/history" },
  {
    children: [
      { element: <Navigate replace to="general" />, index: true },
      { element: <GeneralSettings />, path: "general" },
      { element: <WorkspacesSettings />, path: "workspaces" },
      { element: <ProvidersSettings />, path: "providers" },
      { element: <SkillsSettings />, path: "skills" },
      { element: <McpSettings />, path: "mcp" },
      { element: <PromptsSettings />, path: "prompts" },
    ],
    element: <SettingsLayout />,
    path: "/settings",
  },
  {
    children: workspaceEditChildren,
    element: <WorkspaceEdit />,
    path: "/settings/workspaces/new",
  },
  {
    children: workspaceEditChildren,
    element: <WorkspaceEdit />,
    path: "/settings/workspaces/:workspaceId",
  },
  { element: <ProviderEdit />, path: "/settings/providers/new" },
  { element: <ProviderEdit />, path: "/settings/providers/:providerId" },
  { element: <McpServerEdit />, path: "/settings/mcp/new" },
  { element: <McpServerEdit />, path: "/settings/mcp/:serverName" },
  { element: <PromptEdit />, path: "/settings/prompts/new" },
  { element: <PromptEdit />, path: "/settings/prompts/:promptId" },
  { element: <SkillEdit />, path: "/settings/skills/new" },
  { element: <SkillEdit />, path: "/settings/skills/:skillId" },
  { element: <Navigate replace to="/" />, path: "*" },
]
