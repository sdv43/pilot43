import { crx, defineManifest } from "@crxjs/vite-plugin"
import babel from "@rolldown/plugin-babel"
import react, { reactCompilerPreset } from "@vitejs/plugin-react"
import { defineConfig } from "vite"

// https://vite.dev/config/
export default defineConfig({
  build: {
    modulePreload: false,
    rollupOptions: {
      input: {
        contextReport: "context-report.html",
        offscreen: "offscreen.html",
        sandbox: "sandbox.html",
      },
      output: {
        manualChunks(id) {
          if (id.includes("node_modules")) {
            if (
              id.includes("katex") ||
              id.includes("rehype-katex") ||
              id.includes("remark-math")
            ) {
              return "katex"
            }
            if (
              id.includes("react-syntax-highlighter") ||
              id.includes("refractor") ||
              id.includes("lowlight")
            ) {
              return "syntax-highlight"
            }
            if (id.includes("highlight.js") || id.includes("highlightjs")) {
              return "highlight-langs"
            }
            if (
              id.includes("react-markdown") ||
              id.includes("remark-") ||
              id.includes("rehype-") ||
              id.includes("micromark") ||
              id.includes("unified") ||
              id.includes("hast-") ||
              id.includes("mdast-")
            ) {
              return "markdown"
            }
            if (
              id.includes("react") ||
              id.includes("scheduler") ||
              id.includes("zustand")
            ) {
              return "react"
            }
            if (id.includes("openai")) {
              return "openai"
            }
            if (id.includes("ollama")) {
              return "ollama"
            }
            if (id.includes("@openrouter")) {
              return "openrouter"
            }
            if (id.includes("@modelcontextprotocol")) {
              return "mcp"
            }
            if (id.includes("@mozilla/readability")) {
              return "readability"
            }
            if (id.includes("@tanstack")) {
              return "query"
            }
            return "vendor"
          }
        },
      },
    },
  },
  plugins: [
    react(),
    babel({ presets: [reactCompilerPreset()] }),
    crx({
      manifest: defineManifest({
        // Rendered from public/icon.svg.
        icons: {
          "16": "public/16.png",
          "32": "public/32.png",
          "48": "public/48.png",
          "128": "public/128.png",
        },
        action: {
          default_icon: {
            "16": "public/16.png",
            "32": "public/32.png",
          },
          default_title: "Open Pilot43",
        },
        background: {
          service_worker: "src/background/service-worker.ts",
        },
        content_security_policy: {
          sandbox:
            "sandbox allow-scripts; default-src 'none'; script-src 'self' 'unsafe-eval'; connect-src 'self' chrome-extension:; img-src 'none'; media-src 'none'; object-src 'none'; child-src 'none'; worker-src 'self' blob:;",
        },
        content_scripts: [
          {
            js: ["src/content/content.ts"],
            matches: ["<all_urls>"],
          },
        ],
        host_permissions: ["<all_urls>"],
        manifest_version: 3,
        name: "Pilot43",
        permissions: ["sidePanel", "tabs", "activeTab", "offscreen"],
        sandbox: {
          pages: ["sandbox.html"],
        },
        side_panel: {
          default_path: "sidepanel.html",
        },
        version: "2.5.0",
        description: "Pilot43 provides AI-powered assistance for web browsing.",
      }),
    }),
  ],
})
