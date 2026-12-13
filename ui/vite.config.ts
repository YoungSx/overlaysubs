import { defineConfig, type Plugin } from "vite"
import react from "@vitejs/plugin-react"
import tailwindcss from "@tailwindcss/vite"
import { fileURLToPath } from "node:url"
import { readFileSync } from "node:fs"

// The settings window is built here and embedded into the Tauri binary with
// `frontendDist: "../ui/dist"`. `public/` holds the overlay page, which the Rust side also
// serves to a streaming app's browser source straight from `ui/public`.

// The app version lives in the workspace Cargo.toml; the About page shows it without a second
// copy to keep in sync.
function appVersion(): string {
  const cargo = readFileSync(fileURLToPath(new URL("../Cargo.toml", import.meta.url)), "utf8")
  const m = /\[workspace\.package\][\s\S]*?^version = "([^"]+)"/m.exec(cargo)
  if (!m) throw new Error("no [workspace.package] version in Cargo.toml")
  return m[1]
}

/**
 * `public/overlay.js` imports `../shared/*.js` as plain modules, because the Rust side serves
 * those same files to a browser source. Vite copies `public/` verbatim and never follows those
 * imports, so the shared modules are emitted next to it explicitly.
 */
function sharedModules(): Plugin {
  const files = ["i18n.js", "overlay-config.js"]
  return {
    name: "overlaysubs-shared-modules",
    apply: "build",
    generateBundle() {
      for (const name of files) {
        this.emitFile({
          type: "asset",
          fileName: `shared/${name}`,
          source: readFileSync(fileURLToPath(new URL(`./shared/${name}`, import.meta.url)), "utf8"),
        })
      }
    },
  }
}

/**
 * `npm run dev` runs the window in a plain browser against a simulated Tauri bridge
 * (dev/mock-tauri.js), so the layout can be reviewed without a Rust build. The production
 * bundle never imports the mock.
 */
function mockBridge(): Plugin {
  return {
    name: "overlaysubs-mock-bridge",
    apply: "serve",
    transformIndexHtml(html: string) {
      // Vite can append `?t=<mtime>` to the entry after an edit; keep the match tolerant.
      return html.replace(
        /(<script type="module" src="\/src\/main\.tsx[^"]*"><\/script>)/,
        '<script src="/dev/mock-tauri.js"></script>\n    $1',
      )
    },
  }
}

export default defineConfig({
  plugins: [react(), tailwindcss(), sharedModules(), mockBridge()],
  define: { __APP_VERSION__: JSON.stringify(appVersion()) },
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  build: {
    outDir: "dist",
    emptyOutDir: true,
    // WebView2 on Windows; WKWebView on macOS 13+, whose oldest is Safari 16.0 (no class static blocks).
    target: ["chrome110", "safari16"],
    rollupOptions: {
      output: {
        entryFileNames: "assets/[name]-[hash].js",
        chunkFileNames: "assets/[name]-[hash].js",
        assetFileNames: "assets/[name]-[hash][extname]",
      },
    },
  },
  server: { port: 1420, strictPort: true, fs: { allow: [".."] } },
  clearScreen: false,
})
