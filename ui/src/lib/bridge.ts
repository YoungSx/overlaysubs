import { invoke as tauriInvoke } from "@tauri-apps/api/core"
import { listen as tauriListen, type UnlistenFn } from "@tauri-apps/api/event"
import type { Commands, Caption, DownloadProgress, UpdateProgress } from "./types"

/**
 * The one place the window talks to Rust. Every failed command is logged to the app's log file
 * under its own name before the error reaches the caller, so a toast that has already faded
 * still leaves a trace on the About page.
 */
export async function invoke<K extends keyof Commands>(
  cmd: K,
  ...args: Commands[K]["args"] extends Record<string, never> ? [] : [Commands[K]["args"]]
): Promise<Commands[K]["result"]> {
  const payload = args[0] as Record<string, unknown> | undefined
  try {
    return (await tauriInvoke(cmd, payload)) as Commands[K]["result"]
  } catch (e) {
    void logUiError(`${cmd}: ${String(e)}`)
    throw e
  }
}

export function logUiError(msg: string): Promise<void> {
  return tauriInvoke("ui_error", { msg }).then(
    () => undefined,
    () => undefined,
  )
}

export interface AppEvents {
  caption: Caption
  download: DownloadProgress
  "update-download": UpdateProgress
  running: boolean
  "overlay-visible": boolean
  settings: unknown
  error: string
}

export function listen<K extends keyof AppEvents>(event: K, fn: (payload: AppEvents[K]) => void): Promise<UnlistenFn> {
  return tauriListen<K>(event, (e) => fn(e.payload as AppEvents[K]))
}

/** Report uncaught errors from this window to the log file as well as the console. */
export function installErrorReporting(scope: string) {
  window.addEventListener("error", (e) => {
    void logUiError(`${scope}: ${e.message} (${e.filename}:${e.lineno})`)
  })
  window.addEventListener("unhandledrejection", (e) => {
    void logUiError(`${scope}: ${String(e.reason)}`)
  })
}
