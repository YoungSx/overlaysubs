import { describe, expect, it } from "vitest"
import { ariaHotkey, setupState } from "./setup"
import type { Snapshot } from "./types"

describe("ariaHotkey", () => {
  it("names the keys as aria-keyshortcuts does", () => {
    expect(ariaHotkey("CmdOrCtrl+Shift+T")).toBe("Control+Shift+T")
    expect(ariaHotkey("Option + Cmd + K")).toBe("Alt+Meta+K")
    expect(ariaHotkey("")).toBe("")
  })
})

describe("setupState", () => {
  const snap = (overrides: Omit<Partial<Snapshot>, "settings"> & { settings?: Partial<Snapshot["settings"]> } = {}) => {
    const { settings: settingsOverride, ...rest } = overrides
    return {
      downloaded: ["vad-1"],
      asr_api_configured: false,
      translator_api_configured: false,
      ...rest,
      settings: {
        selection: { asr: "asr-1", translator: "tr-1", vad: "vad-1" },
        asr_backend: "local",
        translator_backend: "local",
        ...settingsOverride,
      },
    } as unknown as Snapshot
  }

  it("reports not ready when a cloud backend has no saved API key", () => {
    const s = snap({ settings: { asr_backend: "cloud", translator_backend: "cloud" }, asr_api_configured: true, translator_api_configured: false })
    const res = setupState(s)
    expect(res.missing).toEqual([])
    expect(res.cloudMissing).toBe(true)
    expect(res.ready).toBe(false)
  })

  it("reports ready when local VAD is downloaded and selected cloud backends are configured", () => {
    const s = snap({ settings: { asr_backend: "cloud", translator_backend: "cloud" }, asr_api_configured: true, translator_api_configured: true })
    const res = setupState(s)
    expect(res.cloudMissing).toBe(false)
    expect(res.ready).toBe(true)
  })
})
