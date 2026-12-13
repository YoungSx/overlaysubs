// @vitest-environment jsdom
import { act } from "react"
import { createRoot } from "react-dom/client"
import { expect, it, vi } from "vitest"
import { invoke } from "@/lib/bridge"
import type { Snapshot, UpdateInfo } from "@/lib/types"
import { SettingsProvider, useStore } from "./store"

vi.mock("@/lib/bridge", () => ({ invoke: vi.fn(), listen: vi.fn().mockResolvedValue(() => undefined) }))

const snapshot = {
  settings: { source: { kind: "system", device: null }, selection: null, ui_lang: "en", overlay: {}, browser_source_port: 1421 },
  terms_accepted: false,
  downloaded: [],
  running: false,
} as unknown as Snapshot

it("opens a link in the browser instead of navigating the window", async () => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  vi.mocked(invoke).mockImplementation(async (cmd) => (cmd === "snapshot" ? structuredClone(snapshot) : cmd === "history" ? [] : null))
  const container = document.body.appendChild(document.createElement("div"))
  const root = createRoot(container)
  const toast = { success: vi.fn(), error: vi.fn(), warning: vi.fn() }
  await act(async () =>
    root.render(
      <SettingsProvider snapshot={snapshot} toastApi={toast}>
        <span dangerouslySetInnerHTML={{ __html: '<a href="https://example.com/license" data-external><b>license</b></a>' }} />
      </SettingsProvider>,
    ),
  )

  const click = new MouseEvent("click", { bubbles: true, cancelable: true })
  container.querySelector("b")!.dispatchEvent(click)

  expect(click.defaultPrevented).toBe(true)
  expect(invoke).toHaveBeenCalledWith("open_url", { url: "https://example.com/license" })
  await act(async () => root.unmount())
  container.remove()
})

it("a manual update check reports no update and brings a dismissed banner back", async () => {
  let latest = { current: "1.0.0", latest: "1.1.0", url: "", downloadable: false } as UpdateInfo | null
  vi.mocked(invoke).mockImplementation(async (cmd) =>
    cmd === "snapshot" ? structuredClone(snapshot) : cmd === "history" ? [] : cmd === "check_update" ? latest : null,
  )
  let store!: ReturnType<typeof useStore>
  const Probe = () => ((store = useStore()), null)
  const root = createRoot(document.body.appendChild(document.createElement("div")))
  const toast = { success: vi.fn(), error: vi.fn(), warning: vi.fn() }
  await act(async () =>
    root.render(
      <SettingsProvider snapshot={snapshot} toastApi={toast}>
        <Probe />
      </SettingsProvider>,
    ),
  )

  await act(() => store.checkUpdate(true))
  await act(async () => store.dismissUpdate())
  expect([store.update?.latest, store.updateDismissed]).toEqual(["1.1.0", true])
  await act(() => store.checkUpdate(true))
  expect(store.updateDismissed).toBe(false)

  latest = null
  await act(() => store.checkUpdate(true))
  expect(toast.success).toHaveBeenCalledWith("Up to date")
  await act(async () => root.unmount())
})
