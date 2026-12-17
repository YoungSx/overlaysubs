// @vitest-environment jsdom
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { InlineSelect } from "@/components/controls"
import { invoke, listen } from "@/lib/bridge"
import type { Snapshot } from "@/lib/types"
import { TranslatePage } from "@/pages/translate"
import { SettingsProvider } from "./store"
import { useAudioApps } from "./use-audio-apps"

vi.mock("@/lib/bridge", () => ({ invoke: vi.fn(), listen: vi.fn().mockResolvedValue(() => undefined) }))

const browser: [string, string][] = [["browser.exe", "Browser"]]
const withPlayer: [string, string][] = [...browser, ["player.exe", "New player"]]

const snapshot: Snapshot = {
  settings: {
    models_dir: null,
    tier: "cpu",
    selection: { vad: "vad", asr: "asr", translator: "translator" },
    source: { kind: "app", device: "saved.exe" },
    session: {
      source_lang: null,
      target_lang: "en",
      alt_target_lang: "ja",
      form: null,
      use_context: false,
      glossary: [],
      topic: "",
    },
    asr_device: "auto",
    translator_device: "auto",
    hotkey: "Ctrl+Shift+T",
    ui_lang: "en",
    overlay: {},
    browser_source: false,
    browser_source_port: 1421,
    auto_update: false,
    diarize: false,
    theme: null,
    dock: { edge: "none", height: 120 },
  },
  terms_accepted: true,
  registry: { models: [] },
  downloaded: ["vad", "asr", "translator"],
  running: false,
  overlay_visible: false,
  models_dir: "models",
  platform: "windows",
  devices: { outputs: [], inputs: [] },
  hardware: null,
  gpu_build: false,
  diarize_build: false,
  dock_available: true,
}

describe("audio app picker", () => {
  let container: HTMLDivElement
  let root: Root
  let visibility: ReturnType<typeof vi.spyOn>
  const onError = vi.fn()

  function Picker({ enabled }: { enabled: boolean }) {
    const { apps, refreshApps } = useAudioApps(enabled, onError)
    return (
      <>
        <InlineSelect
          ariaLabel="Application"
          value={null}
          options={apps.map(([value, label]) => ({ value, label }))}
          onChange={() => undefined}
          onOpenChange={(open) => {
            if (open) void refreshApps()
          }}
        />
        <output>{JSON.stringify(apps)}</output>
      </>
    )
  }

  async function render(enabled: boolean) {
    await act(async () => root.render(<Picker enabled={enabled} />))
  }

  function listedApps() {
    return JSON.parse(container.querySelector("output")!.textContent!)
  }

  async function tick() {
    await act(async () => vi.advanceTimersByTime(3000))
  }

  async function focus() {
    await act(async () => window.dispatchEvent(new Event("focus")))
  }

  beforeEach(() => {
    vi.useFakeTimers()
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true)
    vi.stubGlobal(
      "ResizeObserver",
      class {
        observe() {}
        unobserve() {}
        disconnect() {}
      },
    )
    Object.defineProperty(HTMLElement.prototype, "scrollIntoView", { configurable: true, value: vi.fn() })
    visibility = vi.spyOn(document, "visibilityState", "get").mockReturnValue("visible")
    vi.mocked(invoke).mockReset().mockResolvedValue(browser)
    vi.mocked(listen).mockClear()
    onError.mockReset()
    container = document.createElement("div")
    document.body.append(container)
    root = createRoot(container)
  })

  afterEach(async () => {
    await act(async () => root.unmount())
    container.remove()
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
    vi.useRealTimers()
  })

  it("fetches only while the app picker is enabled", async () => {
    await render(false)
    await tick()
    await focus()
    expect(invoke).not.toHaveBeenCalled()

    await render(true)
    expect(invoke).toHaveBeenCalledExactlyOnceWith("audio_apps")
    expect(listedApps()).toEqual(browser)

    await render(false)
    await tick()
    await focus()
    expect(invoke).toHaveBeenCalledTimes(1)
  })

  it("refreshes the real dropdown when it opens after a new program starts", async () => {
    await render(true)
    vi.mocked(invoke).mockResolvedValue(withPlayer)
    const trigger = container.querySelector('[role="combobox"]')!
    await act(async () => {
      trigger.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true }))
    })

    expect(invoke).toHaveBeenCalledTimes(2)
    expect(listedApps()).toEqual(withPlayer)
    expect(document.querySelector('[role="listbox"]')?.textContent).toContain("New player")
  })

  it("updates new and closed audio sessions without switching sources", async () => {
    vi.mocked(invoke).mockResolvedValueOnce([])
    await render(true)
    expect(listedApps()).toEqual([])

    vi.mocked(invoke).mockResolvedValue(withPlayer)
    await tick()
    expect(listedApps()).toEqual(withPlayer)

    vi.mocked(invoke).mockResolvedValue(browser)
    await tick()
    expect(listedApps()).toEqual(browser)
  })

  it("pauses while hidden and refreshes when the window becomes visible or focused", async () => {
    visibility.mockReturnValue("hidden")
    await render(true)
    await tick()
    await focus()
    expect(invoke).not.toHaveBeenCalled()

    visibility.mockReturnValue("visible")
    await act(async () => document.dispatchEvent(new Event("visibilitychange")))
    expect(listedApps()).toEqual(browser)

    vi.mocked(invoke).mockResolvedValue(withPlayer)
    await focus()
    expect(listedApps()).toEqual(withPlayer)
  })

  it("shares a slow request across polling, focus and dropdown opening", async () => {
    let complete!: (apps: [string, string][]) => void
    vi.mocked(invoke).mockReturnValueOnce(new Promise((resolve) => {
      complete = resolve
    }))
    await render(true)
    await tick()
    await focus()
    await act(async () => {
      container.querySelector('[role="combobox"]')!.dispatchEvent(
        new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true }),
      )
    })
    expect(invoke).toHaveBeenCalledTimes(1)

    await act(async () => complete(browser))
    expect(listedApps()).toEqual(browser)
    await tick()
    expect(invoke).toHaveBeenCalledTimes(2)
  })

  it("ignores an old response after switching away and back to app audio", async () => {
    let complete!: (apps: [string, string][]) => void
    vi.mocked(invoke).mockReturnValueOnce(new Promise((resolve) => {
      complete = resolve
    }))
    await render(true)
    await render(false)
    vi.mocked(invoke).mockResolvedValue(withPlayer)
    await render(true)
    expect(listedApps()).toEqual(withPlayer)

    await act(async () => complete(browser))
    expect(listedApps()).toEqual(withPlayer)
  })

  it("keeps the successful list on errors and reports repeated failures once until recovery", async () => {
    await render(true)
    const failure = new Error("audio service unavailable")
    vi.mocked(invoke).mockRejectedValue(failure)
    await tick()
    await focus()
    expect(listedApps()).toEqual(browser)
    expect(onError).toHaveBeenCalledExactlyOnceWith(failure)

    vi.mocked(invoke).mockResolvedValue(withPlayer)
    await tick()
    expect(listedApps()).toEqual(withPlayer)

    vi.mocked(invoke).mockRejectedValue(failure)
    await tick()
    expect(listedApps()).toEqual(withPlayer)
    expect(onError).toHaveBeenCalledTimes(2)
  })

  async function renderTranslatePage(getApps: () => [string, string][]) {
    vi.mocked(invoke).mockImplementation(async (cmd) => {
      if (cmd === "snapshot") return structuredClone(snapshot)
      if (cmd === "audio_apps") return getApps()
      if (cmd === "history") return []
      return null
    })
    await act(async () => root.render(
      <SettingsProvider
        snapshot={snapshot}
        toastApi={{ success: vi.fn(), error: onError, warning: vi.fn() }}
      >
        <TranslatePage />
      </SettingsProvider>,
    ))
  }

  async function openAppPicker() {
    await act(async () => {
      container.querySelector('[role="combobox"][aria-label="App"]')!.dispatchEvent(
        new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true }),
      )
    })
  }

  function appRequests() {
    return vi.mocked(invoke).mock.calls.filter(([cmd]) => cmd === "audio_apps").length
  }

  it("connects dropdown refresh to the Translate page and keeps a saved unavailable app selectable", async () => {
    let runningApps = browser
    await renderTranslatePage(() => runningApps)
    const previousRequests = appRequests()
    runningApps = withPlayer
    await openAppPicker()

    expect(appRequests()).toBe(previousRequests + 1)
    const list = document.querySelector('[role="listbox"]')!.textContent
    expect(list).toContain("New player")
    expect(list).toContain("saved.exe")
    expect(onError).not.toHaveBeenCalled()
  })

  it("refreshes the Translate page after translation starts while the source stays app audio", async () => {
    let runningApps = browser
    await renderTranslatePage(() => runningApps)
    await openAppPicker()
    const previousRequests = appRequests()
    runningApps = withPlayer
    const onRunning = vi.mocked(listen).mock.calls.find(([event]) => event === "running")![1]
    await act(async () => onRunning(true))

    expect(appRequests()).toBe(previousRequests + 1)
    expect(document.querySelector('[role="listbox"]')!.textContent).toContain("New player")
  })
})
