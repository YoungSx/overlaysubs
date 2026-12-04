import * as React from "react"
import { createRoot } from "react-dom/client"
import "@fontsource-variable/instrument-sans"
import "@fontsource/ibm-plex-mono/400.css"
import "@fontsource/ibm-plex-mono/500.css"
import "./index.css"
import { App } from "./App"
import { invoke, installErrorReporting } from "./lib/bridge"
import { detectUiLang } from "./lib/i18n"
import { overlayConfig } from "./lib/overlay"
import type { Snapshot } from "./lib/types"

installErrorReporting("settings page")

/** The window has no theme switch: it follows the OS appearance, like the app did before. */
function followSystemTheme() {
  const media = window.matchMedia("(prefers-color-scheme: dark)")
  const apply = () => {
    document.documentElement.classList.toggle("dark", media.matches)
    document.documentElement.style.colorScheme = media.matches ? "dark" : "light"
  }
  apply()
  media.addEventListener("change", apply)
}

followSystemTheme()

async function bootstrap() {
  const snapshot: Snapshot = await invoke("snapshot")
  snapshot.settings.overlay = overlayConfig(snapshot.settings.overlay)
  if (!snapshot.settings.ui_lang) {
    // The OS language decides the first launch's UI language; the save must not keep the window
    // blank if it fails, since the detected language still applies for this session.
    snapshot.settings.ui_lang = detectUiLang(navigator.languages)
    await invoke("save_settings", { settings: snapshot.settings }).catch(() => undefined)
  }
  document.documentElement.lang = snapshot.settings.ui_lang || "en"
  const root = document.getElementById("root")
  if (!root) throw new Error("#root missing")
  createRoot(root).render(
    <React.StrictMode>
      <App initial={snapshot} />
    </React.StrictMode>,
  )
}

void bootstrap()
