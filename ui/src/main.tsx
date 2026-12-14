import * as React from "react"
import { createRoot } from "react-dom/client"
import "./index.css"
import { App } from "./App"
import { invoke, installErrorReporting } from "./lib/bridge"
import { detectUiLang } from "./lib/i18n"
import { overlayConfig } from "./lib/overlay"
import { applyTheme } from "./lib/theme"
import type { Snapshot } from "./lib/types"

installErrorReporting("settings page")

const stopPreloadTheme = applyTheme(null)

async function bootstrap() {
  const snapshot: Snapshot = await invoke("snapshot")
  stopPreloadTheme()
  snapshot.settings.overlay = overlayConfig(snapshot.settings.overlay)
  if (!snapshot.settings.ui_lang) {
    // The OS language decides the first launch's UI language; the save must not keep the window
    // blank if it fails, since the detected language still applies for this session.
    snapshot.settings.ui_lang = detectUiLang(navigator.languages)
    await invoke("save_settings", { settings: snapshot.settings }).catch(() => undefined)
  }
  const root = document.getElementById("root")
  if (!root) throw new Error("#root missing")
  createRoot(root).render(
    <React.StrictMode>
      <App initial={snapshot} />
    </React.StrictMode>,
  )
}

void bootstrap()
