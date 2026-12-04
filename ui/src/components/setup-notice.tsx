import { CircleAlert } from "lucide-react"
import { Button } from "@/components/ui/button"
import { useStore } from "@/app/store"
import { setupState } from "@/lib/setup"

/**
 * The setup prompt belongs on every page except the setup page itself: a user who wandered to
 * Subtitles should not have to hunt for why Start is disabled.
 */
export function SetupNotice() {
  const { i18n, snapshot, page, setPage } = useStore()
  const { t } = i18n
  const { ready } = setupState(snapshot)
  if (ready || page === "models") return null
  return (
    <div className="mb-6 flex items-center gap-3 rounded-xl border border-warning/35 bg-warning/8 px-4 py-3">
      <CircleAlert className="size-4 shrink-0 text-warning" />
      <p className="min-w-0 flex-1 text-[13px] text-foreground/90">{t("need_setup_long")}</p>
      <Button size="sm" variant="outline" className="shrink-0" onClick={() => setPage("models")}>
        {t("goto_models")}
      </Button>
    </div>
  )
}
