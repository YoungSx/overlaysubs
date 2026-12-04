import * as React from "react"
import { invoke } from "@/lib/bridge"

/** Keep the visible app picker current as programs create and close audio sessions. */
export function useAudioApps(enabled: boolean, onError: (error: unknown) => void) {
  const [apps, setApps] = React.useState<[string, string][]>([])
  const onErrorRef = React.useRef(onError)
  const refreshRef = React.useRef<() => Promise<void>>(() => Promise.resolve())
  onErrorRef.current = onError

  const refreshApps = React.useCallback(() => refreshRef.current(), [])

  React.useEffect(() => {
    if (!enabled) return
    let cancelled = false
    let pending: Promise<void> | null = null
    let lastError: string | null = null

    const refresh = (): Promise<void> => {
      if (cancelled || document.visibilityState === "hidden") return Promise.resolve()
      if (pending) return pending
      pending = invoke("audio_apps")
        .then(
          (list) => {
            if (cancelled) return
            setApps(list)
            lastError = null
          },
          (error) => {
            // A temporary failure keeps the last successful list available. Report repeated
            // failures once until enumeration recovers, so polling does not flood the toasts.
            if (cancelled || lastError === String(error)) return
            lastError = String(error)
            onErrorRef.current(error)
          },
        )
        .finally(() => {
          pending = null
        })
      return pending
    }

    refreshRef.current = refresh
    void refresh()
    const timer = window.setInterval(() => void refresh(), 3000)
    window.addEventListener("focus", refresh)
    document.addEventListener("visibilitychange", refresh)

    return () => {
      cancelled = true
      refreshRef.current = () => Promise.resolve()
      window.clearInterval(timer)
      window.removeEventListener("focus", refresh)
      document.removeEventListener("visibilitychange", refresh)
    }
  }, [enabled])

  return { apps, refreshApps }
}
