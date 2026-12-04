import type { Snapshot } from "./types"

/** The three models a session needs; the speaker models are optional and ship with the app. */
export function setupState(snapshot: Snapshot) {
  const sel = snapshot.settings.selection
  const missing = sel ? [sel.vad, sel.asr, sel.translator].filter((id) => !snapshot.downloaded.includes(id)) : []
  return { selected: sel, missing, ready: !!sel && missing.length === 0 }
}

export function modelById(snapshot: Snapshot, id: string) {
  return snapshot.registry.models.find((m) => m.id === id)
}

/** Bytes as `12.4 MB` / `19.53 GB`; sizes here are hundreds of MB to tens of GB. */
export function formatBytes(bytes: number): string {
  if (bytes < 1e8) return `${(bytes / 1e6).toFixed(1)} MB`
  return `${(bytes / 1e9).toFixed(2)} GB`
}

/** `CmdOrCtrl+Shift+T` reads as `Ctrl ⇧ T` on Windows and `⌘ ⇧ T` on macOS. */
export function prettyHotkey(hotkey: string): string {
  const mac = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform)
  return hotkey
    .replace(/CmdOrCtrl|CommandOrControl/gi, mac ? "⌘" : "Ctrl")
    .replace(/Command|Cmd/gi, "⌘")
    .replace(/Control|Ctrl/gi, "Ctrl")
    .replace(/Shift/gi, "⇧")
    .replace(/Alt|Option/gi, mac ? "⌥" : "Alt")
    .replace(/\s*\+\s*/g, " ")
}
