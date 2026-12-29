import babel from "@rolldown/plugin-babel"
import react, { reactCompilerPreset } from "@vitejs/plugin-react"
import { defineConfig } from "vite"

export default defineConfig({
  build: {
    rollupOptions: {
      input: {
        frame: "frame.html",
        main: "index.html",
      },
    },
  },
  plugins: [react(), babel({ presets: [reactCompilerPreset()] })],
  server: {
    port: 5174,
  },
})
