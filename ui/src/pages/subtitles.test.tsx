// @vitest-environment jsdom
import { act } from "react"
import { createRoot } from "react-dom/client"
import { afterEach, beforeEach, expect, it, vi } from "vitest"
import { invoke } from "@/lib/bridge"
import { OVERLAY_DEFAULTS } from "@/lib/overlay"
import type { Snapshot } from "@/lib/types"
import { SettingsProvider } from "@/app/store"
import { SubtitlesPage } from "./subtitles"

vi.mock("@/lib/bridge", () => ({ invoke: vi.fn(), listen: vi.fn().mockResolvedValue(() => undefined) }))

const snapshot = {
  settings: {
    models_dir: null,
    tier: null,
    selection: null,
    source: { kind: "system", device: null },
    session: { source_lang: null, target_lang: "en", alt_target_lang: "ja", form: null, use_context: false, glossary: [], topic: "" },
    asr_device: "auto",
    translator_device: "auto",
    hotkey: "Ctrl+Shift+T",
    ui_lang: "en",
    overlay: OVERLAY_DEFAULTS,
    browser_source: false,
    browser_source_port: 1421,
    auto_update: false,
    diarize: false,
    theme: null,
    dock: { edge: "none", height: 120 },
  },
  terms_accepted: true,
  registry: { models: [] },
  downloaded: [],
  running: false,
  overlay_visible: false,
  models_dir: "models",
  platform: "windows",
  devices: { outputs: [], inputs: [] },
  hardware: null,
  gpu_build: false,
  diarize_build: false,
  dock_available: true,
} as unknown as Snapshot

let container: HTMLDivElement
let root: ReturnType<typeof createRoot>

async function render(overrides: Partial<Snapshot>) {
  const s = { ...snapshot, ...overrides }
  vi.mocked(invoke).mockImplementation(async (cmd) =>
    cmd === "snapshot" ? structuredClone(s) : cmd === "history" ? [] : null,
  )
  container = document.body.appendChild(document.createElement("div"))
  root = createRoot(container)
  await act(async () =>
    root.render(
      <SettingsProvider snapshot={s} toastApi={{ success: vi.fn(), error: vi.fn(), warning: vi.fn() }}>
        <SubtitlesPage />
      </SettingsProvider>,
    ),
  )
}

/** The bar's edge control, offered only where the desktop can reserve a strip for it. */
const edgeControl = () => container.querySelector('[role="radiogroup"][aria-label="Position"]')

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true)
  // Radix measures its triggers; jsdom has no layout, so a no-op observer is enough here.
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  )
})

afterEach(async () => {
  await act(async () => root.unmount())
  container.remove()
  vi.restoreAllMocks()
})

it("offers the bar where the platform can reserve desktop space", async () => {
  await render({ dock_available: true, platform: "windows" })
  expect(edgeControl()).not.toBeNull()
})

it("leaves the bar out where it cannot, rather than showing a control that does nothing", async () => {
  await render({ dock_available: false, platform: "macos" })
  expect(edgeControl()).toBeNull()
  expect(container.textContent).not.toContain("Docked bar")
})
