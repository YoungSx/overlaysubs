import * as React from "react"
import { Captions, FileText, FileVideo } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty"
import { PageHeader } from "@/components/page-header"
import { useStore } from "@/app/store"
import { invoke } from "@/lib/bridge"
import { clock } from "@/lib/format"
import { translationLang } from "@/lib/i18n"
import { save as saveDialog } from "@tauri-apps/plugin-dialog"
import { SpeakerMark } from "@/pages/translate"

export function HistoryPage() {
  const { i18n, history, snapshot, run, toast } = useStore()
  const { t } = i18n

  const exportAs = (format: "txt" | "srt") =>
    void run(`export-${format}`, async () => {
      const path = await saveDialog({
        defaultPath: `overlaysubs.${format}`,
        filters: [{ name: format, extensions: [format] }],
      })
      if (!path) return
      await invoke("export_history", { path, format, withSource: snapshot.settings.overlay.showSource ?? true })
      toast(`${t("exported")} ${t("output_note")}`, "warn")
    })

  return (
    <>
      <PageHeader
        title={t("history")}
        badge={
          history.length ? (
            <Badge variant="secondary" className="font-mono text-[12px] font-normal tabular-nums text-muted-foreground">
              {history.length}
            </Badge>
          ) : undefined
        }
        actions={
          history.length ? (
            <>
              <Button size="sm" variant="outline" onClick={() => exportAs("txt")}>
                <FileText className="size-3.5" />
                {t("export_txt")}
              </Button>
              <Button size="sm" variant="outline" onClick={() => exportAs("srt")}>
                <FileVideo className="size-3.5" />
                {t("export_srt")}
              </Button>
            </>
          ) : undefined
        }
      />

      {history.length === 0 ? (
        <Empty className="border border-dashed border-border/80 bg-card/40 py-16">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <Captions className="size-5 text-muted-foreground" />
            </EmptyMedia>
            <EmptyTitle className="text-[14px]">{t("history_empty_title")}</EmptyTitle>
            <EmptyDescription>{t("history_empty_desc")}</EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <HistoryList />
      )}

      <p className="mt-4 max-w-[70ch] text-[12px] leading-relaxed text-muted-foreground/80">{t("output_note")}</p>
    </>
  )
}

/**
 * A long session can produce thousands of lines, so the list renders a window at a time and
 * grows as the reader scrolls instead of mounting every row at once.
 */
const PAGE_SIZE = 80

function HistoryList() {
  const { history, snapshot } = useStore()
  const session = snapshot.settings.session
  const [limit, setLimit] = React.useState(PAGE_SIZE)
  const rows = React.useMemo(() => history.slice(-limit).reverse(), [history, limit])
  const hasMore = history.length > rows.length
  const sentinel = React.useRef<HTMLDivElement>(null)

  React.useEffect(() => {
    const el = sentinel.current
    if (!el || !hasMore) return
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) setLimit((n) => n + PAGE_SIZE)
      },
      { rootMargin: "400px" },
    )
    io.observe(el)
    return () => io.disconnect()
  }, [hasMore])

  return (
    <div>
      <ol className="divide-y divide-border/60 rounded-xl border border-border/80 bg-card px-4">
        {rows.map((e, i) => (
          <li key={`${e.start_ms}-${i}`} className="flex gap-4 py-3">
            <span className="w-10 shrink-0 pt-0.5 font-mono text-[12px] tabular-nums text-muted-foreground/70">
              {clock(e.start_ms)}
            </span>
            <div className="min-w-0">
              <p lang={e.lang || undefined} className="text-[12.5px] leading-snug text-muted-foreground">
                {e.source}
              </p>
              <p lang={translationLang(e.lang, session)} className="mt-0.5 text-[13.5px] leading-snug">
                <SpeakerMark speaker={e.speaker} />
                {e.translation}
              </p>
            </div>
          </li>
        ))}
      </ol>
      <div ref={sentinel} className="h-6" />
    </div>
  )
}
