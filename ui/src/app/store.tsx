import * as React from "react"
import { useAudioApps } from "@/app/use-audio-apps"
import { TooltipProvider } from "@/components/ui/tooltip"
import { invoke, listen } from "@/lib/bridge"
import { translator, type I18n } from "@/lib/i18n"
import { dockHeight, overlayConfig } from "@/lib/overlay"
import { applyTheme } from "@/lib/theme"
import type {
  Bench,
  DownloadProgress,
  Entry,
  Settings,
  Snapshot,
  UpdateInfo,
  UpdateProgress,
} from "@/lib/types"

export type Page = "translate" | "models" | "subtitles" | "history" | "about"

export interface ToastApi {
  success: (message: string) => void
  error: (message: string) => void
  warning: (message: string) => void
}

interface StoreValue {
  snapshot: Snapshot
  i18n: I18n
  page: Page
  setPage: (p: Page) => void
  history: Entry[]
  apps: [string, string][]
  refreshApps: () => Promise<void>
  progress: Record<string, DownloadProgress>
  update: UpdateInfo | null
  updateDismissed: boolean
  updateState: "idle" | "downloading" | "ready" | "failed"
  updateProgress: UpdateProgress | null
  bench: Bench | null
  setBench: (b: Bench | null) => void
  busy: ReadonlySet<string>
  /** Apply a settings change locally, then persist it. Rolls back when the save fails. */
  commit: (mutate: (draft: Settings) => void, opts?: { toast?: string }) => Promise<boolean>
  /** Appearance drags: applied at once, written at most every 80 ms. */
  commitLive: (mutate: (draft: Settings) => void) => void
  /** Flush a pending appearance save before reading the snapshot. */
  settle: () => Promise<void>
  refresh: () => Promise<void>
  /** Run an action under a busy key; a failure becomes an error toast. */
  run: <T>(key: string, fn: () => Promise<T>) => Promise<T | undefined>
  toast: (message: string, kind?: "ok" | "error" | "warn") => void
  /** The startup check runs once and stays silent; a manual check reports its result. */
  checkUpdate: (manual?: boolean) => Promise<void>
  downloadUpdate: (manual?: boolean) => void
  dismissUpdate: () => void
  setOverlayVisible: (show: boolean) => Promise<void>
  sourceUrl: string
}

const StoreContext = React.createContext<StoreValue | null>(null)

export function useStore(): StoreValue {
  const v = React.useContext(StoreContext)
  if (!v) throw new Error("useStore used outside SettingsProvider")
  return v
}

const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v)) as T

/**
 * The settings as they are about to be saved: the appearance clamped, and a pinned bar's height
 * re-measured from it. Any appearance change — font size, line height, the original text, its
 * size — changes how tall the strip has to be, so the measurement lives here rather than in each
 * control that can change one of them.
 */
function settleSettings(d: Settings): Settings {
  d.overlay = overlayConfig(d.overlay)
  if (d.dock?.edge && d.dock.edge !== "none") {
    d.dock = { edge: d.dock.edge, height: dockHeight(d.overlay) }
  }
  return d
}

export function SettingsProvider({
  snapshot: initial,
  toastApi,
  children,
}: {
  snapshot: Snapshot
  toastApi: ToastApi
  children: React.ReactNode
}) {
  const [snapshot, setSnapshot] = React.useState<Snapshot>(initial)
  const [history, setHistory] = React.useState<Entry[]>([])
  const [progress, setProgress] = React.useState<Record<string, DownloadProgress>>({})
  const [update, setUpdate] = React.useState<UpdateInfo | null>(null)
  const [updateDismissed, setUpdateDismissed] = React.useState(false)
  const [updateState, setUpdateState] = React.useState<StoreValue["updateState"]>("idle")
  const [updateProgress, setUpdateProgress] = React.useState<UpdateProgress | null>(null)
  const [bench, setBench] = React.useState<Bench | null>(null)
  const [busy, setBusy] = React.useState<ReadonlySet<string>>(new Set())
  const [page, setPage] = React.useState<Page>("translate")

  const i18n = React.useMemo(() => translator(snapshot.settings.ui_lang), [snapshot.settings.ui_lang])
  // Japanese and Chinese share Han code points; the lang attribute picks their glyph variants.
  React.useLayoutEffect(() => {
    document.documentElement.lang = i18n.lang
  }, [i18n.lang])
  React.useLayoutEffect(() => applyTheme(snapshot.settings.theme), [snapshot.settings.theme])

  // Refs keep the long-lived event handlers and the debounced save on the latest values without
  // re-subscribing on every settings change.
  const settingsRef = React.useRef(snapshot.settings)
  const downloadedRef = React.useRef(snapshot.downloaded)
  const i18nRef = React.useRef(i18n)
  const updateStateRef = React.useRef(updateState)
  settingsRef.current = snapshot.settings
  downloadedRef.current = snapshot.downloaded
  i18nRef.current = i18n
  updateStateRef.current = updateState

  const toast = React.useCallback(
    (message: string, kind: "ok" | "error" | "warn" = "ok") => {
      if (kind === "error") toastApi.error(message)
      else if (kind === "warn") toastApi.warning(message)
      else toastApi.success(message)
    },
    [toastApi],
  )

  // Enumerating apps on macOS may request Screen Recording permission. Keep it scoped to
  // the app picker, and stop polling while another page or audio source is selected.
  const { apps, refreshApps } = useAudioApps(
    page === "translate" && snapshot.settings.source.kind === "app",
    (error) => toast(i18nRef.current.errText(error), "error"),
  )

  const applyLocal = React.useCallback((next: Settings) => {
    settingsRef.current = next
    setSnapshot((s) => ({ ...s, settings: next }))
  }, [])

  // --- appearance (debounced) ------------------------------------------------------------
  const liveTimer = React.useRef<number | null>(null)
  const liveSavedAt = React.useRef(0)
  const liveChain = React.useRef<Promise<void>>(Promise.resolve())
  const liveErrorShown = React.useRef(false)

  const flushLive = React.useCallback(() => {
    if (liveTimer.current != null) {
      window.clearTimeout(liveTimer.current)
      liveTimer.current = null
    }
    const next = settingsRef.current
    liveSavedAt.current = Date.now()
    liveChain.current = liveChain.current
      .catch(() => undefined)
      .then(async () => {
        try {
          await invoke("save_settings", { settings: next })
          liveErrorShown.current = false
        } catch (e) {
          if (!liveErrorShown.current) {
            liveErrorShown.current = true
            toast(i18nRef.current.errText(e), "error")
          }
        }
      })
  }, [toast])

  const commitLive = React.useCallback<StoreValue["commitLive"]>(
    (mutate) => {
      const next = clone(settingsRef.current)
      mutate(next)
      settleSettings(next)
      applyLocal(next)
      if (liveTimer.current != null) return
      const wait = Math.max(0, 80 - (Date.now() - liveSavedAt.current))
      liveTimer.current = window.setTimeout(() => {
        liveTimer.current = null
        flushLive()
      }, wait)
    },
    [applyLocal, flushLive],
  )

  const settle = React.useCallback(async () => {
    if (liveTimer.current != null) flushLive()
    await liveChain.current
  }, [flushLive])

  const commit = React.useCallback<StoreValue["commit"]>(
    async (mutate, opts) => {
      const previous = settingsRef.current
      const next = clone(previous)
      mutate(next)
      settleSettings(next)
      applyLocal(next)
      try {
        await invoke("save_settings", { settings: next })
        if (opts?.toast) toast(opts.toast)
        return true
      } catch (e) {
        applyLocal(previous)
        toast(i18nRef.current.errText(e), "error")
        return false
      }
    },
    [applyLocal, toast],
  )

  const refresh = React.useCallback(async () => {
    await settle()
    const s = await invoke("snapshot")
    settleSettings(s.settings)
    settingsRef.current = s.settings
    setSnapshot(s)
    // A finished download reads as "downloaded" from now on; its leftover 100% would otherwise
    // reappear in place of "missing" once the model is deleted.
    setProgress((p) => Object.fromEntries(Object.entries(p).filter(([id]) => !s.downloaded.includes(id))))
    await refreshApps()
  }, [settle, refreshApps])

  const run = React.useCallback<StoreValue["run"]>(
    async (key, fn) => {
      setBusy((b) => new Set(b).add(key))
      try {
        return await fn()
      } catch (e) {
        toast(i18nRef.current.errText(e), "error")
        return undefined
      } finally {
        setBusy((b) => {
          const n = new Set(b)
          n.delete(key)
          return n
        })
      }
    },
    [toast],
  )

  const setOverlayVisible = React.useCallback(
    async (show: boolean) => {
      setSnapshot((s) => ({ ...s, overlay_visible: show }))
      try {
        await invoke("show_overlay", { show })
      } catch (e) {
        setSnapshot((s) => ({ ...s, overlay_visible: !show }))
        toast(i18nRef.current.errText(e), "error")
      }
    },
    [toast],
  )

  // --- updates ---------------------------------------------------------------------------
  const updateChecked = React.useRef(false)
  const updateInfoRef = React.useRef<UpdateInfo | null>(null)
  updateInfoRef.current = update

  const downloadUpdate = React.useCallback(
    (manual = false) => {
      const info = updateInfoRef.current
      if (!info?.downloadable) return
      const state = updateStateRef.current
      if (state === "downloading" || state === "ready") return
      if (!manual && (!settingsRef.current.auto_update || state === "failed")) return
      updateStateRef.current = "downloading"
      setUpdateState("downloading")
      setUpdateProgress(null)
      void invoke("download_update").then(
        () => {
          updateStateRef.current = "ready"
          setUpdateState("ready")
        },
        (e) => {
          updateStateRef.current = "failed"
          setUpdateState("failed")
          if (manual) toast(i18nRef.current.errText(e), "error")
        },
      )
    },
    [toast],
  )

  const checkUpdate = React.useCallback(
    async (manual = false) => {
      if (!manual && updateChecked.current) return
      updateChecked.current = true
      const u = await invoke("check_update").catch((e) => {
        if (manual) throw e
        return null // the startup check stays quiet when offline or on an API error
      })
      if (!u) {
        if (manual) toast(i18nRef.current.t("no_update"))
        return
      }
      setUpdate(u)
      setUpdateDismissed(false)
      if (settingsRef.current.auto_update) downloadUpdate(false)
    },
    [downloadUpdate, toast],
  )

  const dismissUpdate = React.useCallback(() => setUpdateDismissed(true), [])

  // --- initial load ----------------------------------------------------------------------
  React.useEffect(() => {
    void refresh()
    void invoke("history").then(setHistory, () => undefined)
    void invoke("startup_error").then(
      (e) => e && toast(i18nRef.current.errText(e), "error"),
      () => undefined,
    )
    if (initial.terms_accepted) void checkUpdate()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // --- events ----------------------------------------------------------------------------
  React.useEffect(() => {
    const unlisten: (() => void)[] = []
    const add = (p: Promise<() => void>) => void p.then((f) => unlisten.push(f), () => undefined)
    add(
      listen("caption", (c) => {
        if (c.stage === "final") void invoke("history").then(setHistory, () => undefined)
      }),
    )
    add(
      listen("download", (p) => {
        // The last chunk is emitted before the checksum and rename, so a late event can arrive
        // after the snapshot already lists the model as downloaded. Keep the finished state.
        if (downloadedRef.current.includes(p.id)) return
        setProgress((prev) => ({ ...prev, [p.id]: p }))
      }),
    )
    add(
      listen("update-download", (p) => {
        setUpdateProgress(p)
      }),
    )
    add(
      listen("running", () => {
        void refresh()
      }),
    )
    add(
      listen("overlay-visible", (v) => {
        setSnapshot((s) => ({ ...s, overlay_visible: v }))
      }),
    )
    add(
      listen("error", (msg) => {
        toast(i18nRef.current.errText(msg), "error")
      }),
    )
    // Links in translated strings open in the browser: following one in place would replace this
    // window with the page, and the window has no way back.
    const openExternal = (ev: MouseEvent) => {
      const link = (ev.target as Element | null)?.closest?.<HTMLAnchorElement>('a[href^="http"]')
      if (!link) return
      ev.preventDefault()
      void invoke("open_url", { url: link.href }).catch((e) => toast(i18nRef.current.errText(e), "error"))
    }
    document.addEventListener("click", openExternal)
    return () => {
      unlisten.forEach((f) => f())
      document.removeEventListener("click", openExternal)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // The subtitles page previews the overlay with a sample caption while translation is stopped.
  React.useEffect(() => {
    const on = snapshot.terms_accepted && page === "subtitles" && !snapshot.running
    void invoke("set_overlay_preview", { on }).catch(() => undefined)
  }, [page, snapshot.running, snapshot.terms_accepted])

  // First launch: the Translate page would be an empty shell without models, so open setup.
  const setupReady = React.useMemo(() => {
    const sel = snapshot.settings.selection
    if (!sel) return false
    const needed = [sel.vad]
    if (snapshot.settings.asr_backend !== "cloud") needed.push(sel.asr)
    if (snapshot.settings.translator_backend !== "cloud") needed.push(sel.translator)
    return needed.every((id) => snapshot.downloaded.includes(id))
  }, [snapshot.settings, snapshot.downloaded])
  const firstRender = React.useRef(true)
  React.useEffect(() => {
    if (!firstRender.current) return
    firstRender.current = false
    if (!setupReady) setPage("models")
  }, [setupReady])

  const value: StoreValue = {
    snapshot,
    i18n,
    page,
    setPage,
    history,
    apps,
    refreshApps,
    progress,
    update,
    updateDismissed,
    updateState,
    updateProgress,
    bench,
    setBench,
    busy,
    commit,
    commitLive,
    settle,
    refresh,
    run,
    toast,
    checkUpdate,
    downloadUpdate,
    dismissUpdate,
    setOverlayVisible,
    sourceUrl: `http://127.0.0.1:${snapshot.settings.browser_source_port}/`,
  }

  // The tooltip provider sits at the root once, so any page can attach a tooltip without
  // wrapping its own.
  return (
    <StoreContext.Provider value={value}>
      <TooltipProvider delayDuration={260}>{children}</TooltipProvider>
    </StoreContext.Provider>
  )
}
