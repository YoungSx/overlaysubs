import { Download, ExternalLink, Power, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Progress } from "@/components/ui/progress"
import { useStore } from "@/app/store"
import { invoke } from "@/lib/bridge"
import { fill } from "@/lib/format"

/**
 * A newer release exists. It sits above the page frame rather than inside a page so it is visible
 * wherever the user is, and it never covers content or steals focus.
 */
export function UpdateBanner() {
  const { i18n, update, updateDismissed, updateState, updateProgress, downloadUpdate, dismissUpdate } = useStore()
  const { t } = i18n
  if (!update || updateDismissed) return null

  const ready = updateState === "ready"
  const downloading = updateState === "downloading"
  const pct = updateProgress ? Math.floor((100 * updateProgress.done) / updateProgress.total) : 0
  const message = fill(t(ready ? "update_ready" : "update_available"), {
    latest: update.latest,
    current: update.current,
  })

  return (
    <div
      role="status"
      aria-live="polite"
      className="flex items-center gap-3 border-b border-primary/45 bg-primary/10 px-5 py-2.5"
    >
      <Download className="size-4 shrink-0 text-muted-foreground" />
      <div className="min-w-0 flex-1">
        <p className="truncate text-[12.5px]" title={`${t("update_title")} ${message}`}>
          <span className="font-medium">{t("update_title")}</span>{" "}
          <span className="text-muted-foreground">{message}</span>
        </p>
        {downloading && (
          <div className="mt-1.5 flex items-center gap-2.5">
            <Progress value={pct} className="h-1 max-w-56" />
            <span className="font-mono text-[12px] tabular-nums text-muted-foreground">{pct}%</span>
          </div>
        )}
      </div>
      <div className="flex shrink-0 items-center gap-1.5">
        {ready ? (
          <Button size="sm" className="h-7 text-[12px]" onClick={() => void invoke("install_update")}>
            <Power className="size-3.5" />
            {t("update_install")}
          </Button>
        ) : (
          <>
            {update.downloadable && !downloading && (
              <Button size="sm" className="h-7 text-[12px]" onClick={() => downloadUpdate(true)}>
                {t("update_download")}
              </Button>
            )}
            <Button
              size="sm"
              variant="ghost"
              className="h-7 text-[12px] text-muted-foreground"
              onClick={() => void invoke("open_url", { url: update.url })}
            >
              <ExternalLink className="size-3.5" />
              {t("update_open")}
            </Button>
          </>
        )}
        <Button
          size="icon-xs"
          variant="ghost"
          className="text-muted-foreground"
          aria-label={t("update_later")}
          onClick={dismissUpdate}
        >
          <X className="size-3.5" />
        </Button>
      </div>
    </div>
  )
}
