import type { Snapshot } from "./types"

/** The three models a session needs; the speaker models are optional and ship with the app. */
export function setupState(snapshot: Snapshot) {
  const sel = snapshot.settings.selection
  const s = snapshot.settings
  const missing = sel
    ? [sel.vad, ...(s.asr_backend === "cloud" ? [] : [sel.asr]), ...(s.translator_backend === "cloud" ? [] : [sel.translator])].filter((id) => !snapshot.downloaded.includes(id))
    : []
  const cloudMissing =
    (s.asr_backend === "cloud" && !snapshot.asr_api_configured) ||
    (s.translator_backend === "cloud" && !snapshot.translator_api_configured)
  return { selected: sel, missing, cloudMissing, ready: !!sel && missing.length === 0 && !cloudMissing }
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
  const mac = isMac()
  return hotkey
    .replace(/CmdOrCtrl|CommandOrControl/gi, mac ? "⌘" : "Ctrl")
    .replace(/Command|Cmd/gi, "⌘")
    .replace(/Control|Ctrl/gi, "Ctrl")
    .replace(/Shift/gi, "⇧")
    .replace(/Alt|Option/gi, mac ? "⌥" : "Alt")
    .replace(/\s*\+\s*/g, " ")
}

/** The hotkey as `aria-keyshortcuts` names it: `CmdOrCtrl+Shift+T` is `Control+Shift+T` (`Meta+Shift+T` on macOS). */
export function ariaHotkey(hotkey: string): string {
  const cmdOrCtrl = isMac() ? "Meta" : "Control"
  const names: Record<string, string> = {
    cmdorctrl: cmdOrCtrl,
    commandorcontrol: cmdOrCtrl,
    cmd: "Meta",
    command: "Meta",
    super: "Meta",
    ctrl: "Control",
    control: "Control",
    option: "Alt",
    alt: "Alt",
    shift: "Shift",
  }
  return hotkey
    .split("+")
    .map((k) => k.trim())
    .filter(Boolean)
    .map((k) => names[k.toLowerCase()] ?? k)
    .join("+")
}

const isMac = () => typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform)
