// @vitest-environment jsdom
import { act } from "react"
import { createRoot } from "react-dom/client"
import { afterEach, beforeEach, expect, it, vi } from "vitest"
import { invoke } from "@/lib/bridge"
import { OVERLAY_DEFAULTS } from "@/lib/overlay"
import type { ModelDef, Snapshot } from "@/lib/types"
import { SettingsProvider } from "@/app/store"
import { ModelsPage } from "./models"

vi.mock("@/lib/bridge", () => ({ invoke: vi.fn(), listen: vi.fn().mockResolvedValue(() => undefined) }))
vi.mock("@tauri-apps/plugin-dialog", () => ({ open: vi.fn().mockResolvedValue(null) }))

const MODELS: ModelDef[] = [
  { id: "whisper-large-v3-turbo", kind: "asr", label: "Whisper large-v3-turbo", url: "", file: "a.bin", size: 1_600_000_000, sha256: "", default_for: ["high"] },
  { id: "whisper-small", kind: "asr", label: "Whisper small", url: "", file: "b.bin", size: 480_000_000, sha256: "", default_for: ["low"] },
  { id: "plamo-3-translate-8b-q4_k_m", kind: "translator", label: "PLaMo 3 Translate 8B", url: "", file: "c.gguf", size: 5_200_000_000, sha256: "", default_for: ["high"] },
  { id: "silero-vad-v6.2.0", kind: "vad", label: "Silero VAD v6.2.0", url: "", file: "d.bin", size: 900_000, sha256: "", default_for: [] },
]

const baseSnapshot = (): Snapshot => ({
  settings: {
    models_dir: null,
    tier: "high",
    selection: { asr: "whisper-large-v3-turbo", translator: "plamo-3-translate-8b-q4_k_m", vad: "silero-vad-v6.2.0" },
    source: { kind: "system", device: null },
    session: { source_lang: null, target_lang: "en", alt_target_lang: "ja", form: null, use_context: false, glossary: [], topic: "" },
    asr_device: "auto",
    translator_device: "auto",
    asr_backend: "local",
    translator_backend: "local",
    asr_api_base_url: "https://api.openai.com/v1",
    asr_api_model: "whisper-1",
    translator_api_base_url: "https://api.openai.com/v1",
    translator_api_model: "gpt-4o-mini",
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
  asr_api_configured: false,
  translator_api_configured: false,
  terms_accepted: true,
  registry: { models: MODELS },
  downloaded: ["silero-vad-v6.2.0"],
  running: false,
  overlay_visible: false,
  models_dir: "/tmp/models",
  platform: "linux",
  devices: { outputs: [], inputs: [] },
  hardware: {
    version: 1,
    detected_at: 1_760_000_000,
    hardware: { gpu: { name: "RTX 4070", vram_mb: 12288, unified: false }, ram_mb: 32768, cpu_threads: 16, cpu_name: "Ryzen 7" },
  },
  gpu_build: true,
  diarize_build: false,
  dock_available: false,
})

let container: HTMLDivElement
let root: ReturnType<typeof createRoot>
let toastApi: { success: ReturnType<typeof vi.fn<(m: string) => void>>; error: ReturnType<typeof vi.fn<(m: string) => void>>; warning: ReturnType<typeof vi.fn<(m: string) => void>> }

async function renderPage(initial: Snapshot, handler?: (cmd: string, args: unknown) => Promise<unknown>) {
  let state = structuredClone(initial)
  vi.mocked(invoke).mockImplementation((async (cmd: string, args: unknown) => {
    if (handler) {
      const res = await handler(cmd, args)
      if (res !== undefined) return res
    }
    if (cmd === "snapshot") return structuredClone(state)
    if (cmd === "history") return []
    if (cmd === "save_settings") {
      state.settings = structuredClone((args as { settings: Snapshot["settings"] }).settings)
      return undefined
    }
    if (cmd === "store_cloud_api_key") {
      const { kind, apiKey } = args as { kind: "asr" | "translator"; apiKey: string | null }
      if (kind === "asr") state.asr_api_configured = !!apiKey
      else state.translator_api_configured = !!apiKey
      return !!apiKey
    }
    return null
  }) as typeof invoke)
  container = document.body.appendChild(document.createElement("div"))
  root = createRoot(container)
  toastApi = {
    success: vi.fn<(m: string) => void>(),
    error: vi.fn<(m: string) => void>(),
    warning: vi.fn<(m: string) => void>(),
  }
  await act(async () =>
    root.render(
      <SettingsProvider snapshot={state} toastApi={toastApi}>
        <ModelsPage />
      </SettingsProvider>,
    ),
  )
  return { getState: () => state, setState: (next: Snapshot) => (state = next) }
}

const click = async (el: Element | null) => {
  expect(el).not.toBeNull()
  await act(async () => {
    ;(el as HTMLElement).click()
    await Promise.resolve()
  })
}

const setInput = async (input: HTMLInputElement, value: string) => {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!
  await act(async () => {
    setter.call(input, value)
    input.dispatchEvent(new Event("input", { bubbles: true }))
    input.dispatchEvent(new Event("change", { bubbles: true }))
  })
}

const buttonByText = (text: string) =>
  Array.from(container.querySelectorAll("button")).find((b) => b.textContent?.trim().includes(text)) ?? null

const cloudRadio = (label: string) =>
  container.querySelector(`[role="radiogroup"][aria-label="${label}"] button:last-child`)

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true)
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

it("shows first-run prompt when no hardware check exists and detects on click", async () => {
  const initial = baseSnapshot()
  initial.settings.selection = null
  initial.settings.tier = null
  initial.hardware = null
  await renderPage(initial, async (cmd) => {
    if (cmd === "detect") {
      return {
        hardware: baseSnapshot().hardware!.hardware,
        tier: "high",
        selection: { asr: "whisper-large-v3-turbo", translator: "plamo-3-translate-8b-q4_k_m", vad: "silero-vad-v6.2.0" },
      }
    }
    return undefined
  })

  expect(container.textContent).toContain("Check this PC first")
  await click(buttonByText("Check PC"))
  expect(invoke).toHaveBeenCalledWith("detect")
  expect(container.textContent).not.toContain("Check this PC first")
})

it("keeps rows collapsed by default and auto-expands only the unconfigured row switched to Cloud API", async () => {
  await renderPage(baseSnapshot())
  expect(container.querySelector("#cloud-key-asr")).toBeNull()
  expect(container.querySelector("#cloud-key-translator")).toBeNull()

  await click(cloudRadio("Speech recognition"))
  expect(container.querySelector("#cloud-key-asr")).not.toBeNull()
  expect(container.querySelector("#cloud-key-translator")).toBeNull()
  expect(container.textContent).toContain("Cloud speech recognition sends captured audio")
})

it("tests with draft values, displays full error details without truncation, fetches models, and clears stale models on URL change", async () => {
  await renderPage(baseSnapshot(), async (cmd) => {
    if (cmd === "cloud_api_test") throw "E_CLOUD_HTTP|402 insufficient account balance for requested audio model"
    if (cmd === "cloud_api_models") return ["Index-Translate-9B", "whisper-1"]
    return undefined
  })

  await click(cloudRadio("Speech recognition"))
  const keyInput = container.querySelector("#cloud-key-asr") as HTMLInputElement
  const urlInput = container.querySelector('input[placeholder="https://api.openai.com/v1"]') as HTMLInputElement
  await setInput(urlInput, "https://index-translate.bilibili.com/v1")
  await setInput(keyInput, "sk-temp-123")

  await click(buttonByText("Test connection"))
  expect(invoke).toHaveBeenCalledWith("cloud_api_test", {
    kind: "asr",
    baseUrl: "https://index-translate.bilibili.com/v1",
    model: "whisper-1",
    apiKey: "sk-temp-123",
  })
  expect(container.textContent).toContain("402 insufficient account balance for requested audio model")
  // Detailed error messages must not be truncated
  const errEl = Array.from(container.querySelectorAll("span")).find((s) => s.textContent?.includes("402 insufficient"))
  expect(errEl?.className).not.toContain("truncate")

  await click(buttonByText("Get model list"))
  expect(container.querySelector('button[aria-label="Choose model"]')).not.toBeNull()

  // Changing provider URL must clear stale model choices from the previous provider
  await setInput(urlInput, "https://api.siliconflow.cn/v1")
  expect(container.querySelector('button[aria-label="Choose model"]')).toBeNull()
})

it("saves cloud settings with camelCase args, keeps key input filled, updates badge to Configured, and allows removing the key", async () => {
  await renderPage(baseSnapshot())
  await click(cloudRadio("Speech recognition"))

  const keyInput = container.querySelector("#cloud-key-asr") as HTMLInputElement
  const urlInput = container.querySelector('input[placeholder="https://api.openai.com/v1"]') as HTMLInputElement
  const modelInput = container.querySelector("#cloud-model-asr") as HTMLInputElement
  await setInput(urlInput, "https://index-translate.bilibili.com/v1")
  await setInput(keyInput, "sk-saved-secret")
  await setInput(modelInput, "Index-Translate-9B")

  await click(buttonByText("Save settings"))
  expect(invoke).toHaveBeenCalledWith("store_cloud_api_key", { kind: "asr", apiKey: "sk-saved-secret" })
  expect(keyInput.value).toBe("sk-saved-secret")
  expect(container.textContent).toContain("Key saved")
  expect(container.textContent).toContain("Configured")
  expect(container.textContent).toContain("Cloud settings saved")

  // Remove saved key
  await click(container.querySelector('button[aria-label="Remove saved API key"]'))
  expect(invoke).toHaveBeenCalledWith("store_cloud_api_key", { kind: "asr", apiKey: null })
  expect(keyInput.value).toBe("")
  expect(container.textContent).not.toContain("Key saved")
  expect(container.textContent).toContain("Setup needed")
})

it("shows inline error if storing cloud API key fails during save", async () => {
  await renderPage(baseSnapshot(), async (cmd) => {
    if (cmd === "store_cloud_api_key") throw "E_CLOUD_SECRET_STORE|"
    return undefined
  })
  await click(cloudRadio("Speech recognition"))
  await setInput(container.querySelector("#cloud-key-asr") as HTMLInputElement, "sk-fail")
  await click(buttonByText("Save settings"))
  expect(container.textContent).toContain("secure credential storage")
})

it("disables benchmark in cloud mode and measures RTF in local-ready mode", async () => {
  const ready = baseSnapshot()
  ready.downloaded = ["whisper-large-v3-turbo", "plamo-3-translate-8b-q4_k_m", "silero-vad-v6.2.0"]
  await renderPage(ready, async (cmd) => {
    if (cmd === "benchmark") return { rtf: 0.62, downgraded_to: null }
    return undefined
  })

  await click(buttonByText("Hardware & speed"))
  const measureBtn = buttonByText("Measure speed") as HTMLButtonElement
  expect(measureBtn.disabled).toBe(false)
  await click(measureBtn)
  expect(container.textContent).toContain("0.62")

  await click(cloudRadio("Translation"))
  expect((buttonByText("Measure speed") as HTMLButtonElement).disabled).toBe(true)
  expect(container.textContent).toContain("local speed check is unavailable")
})
