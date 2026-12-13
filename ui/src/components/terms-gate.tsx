import * as React from "react"
import { Badge } from "@/components/ui/badge"
import { Checkbox } from "@/components/ui/checkbox"
import { Button } from "@/components/ui/button"
import { Segmented } from "@/components/controls"
import { useStore } from "@/app/store"
import { invoke } from "@/lib/bridge"
import { cn } from "@/lib/utils"

/**
 * First launch only: the terms have to be accepted before the window is usable. It reads as a
 * single document — the title, the text, one checkbox, one button — not a modal over a dead app.
 */
export function TermsGate() {
  const { i18n, snapshot, refresh } = useStore()
  const { t } = i18n
  const [lang, setLang] = React.useState<"en" | "ja">(snapshot.settings.ui_lang === "ja" ? "ja" : "en")
  const [text, setText] = React.useState("")
  const [agreed, setAgreed] = React.useState(false)
  const [accepting, setAccepting] = React.useState(false)

  React.useEffect(() => {
    let live = true
    void invoke("terms_text", { lang }).then(
      (v) => live && setText(v),
      () => live && setText(""),
    )
    return () => {
      live = false
    }
  }, [lang])

  const accept = async () => {
    setAccepting(true)
    try {
      await invoke("accept_terms")
      await refresh()
    } finally {
      setAccepting(false)
    }
  }

  return (
    <div className="page-scroll flex h-full flex-col overflow-y-auto">
      <div className="mx-auto w-full max-w-[42rem] flex-1 px-8 pt-12 pb-10">
        <div className="mb-6 flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
          <div className="min-w-0">
            <h1 className="text-[24px] leading-tight font-semibold tracking-[-0.02em]">{t("terms_title")}</h1>
            <p className="mt-2 max-w-[52ch] text-[13px] leading-relaxed text-muted-foreground">{t("terms_intro")}</p>
            {/* The PLaMo Community License asks for this credit and a link to the license wherever the model is offered. */}
            <p className="mt-2 max-w-[52ch] text-[12px] leading-relaxed text-muted-foreground [&_a]:underline [&_a]:underline-offset-2 [&_a]:hover:text-foreground">
              <Badge variant="secondary" className="mr-1.5 align-[1px] font-normal">
                Built with PLaMo
              </Badge>
              <span dangerouslySetInnerHTML={{ __html: t("about_plamo_license") }} />
            </p>
          </div>
          <Segmented
            ariaLabel={t("language")}
            value={lang}
            onChange={setLang}
            options={[
              { value: "en", label: "English" },
              { value: "ja", label: "日本語" },
            ]}
          />
        </div>

        <pre className="page-scroll max-h-[56vh] overflow-auto rounded-xl border border-border/80 bg-card px-6 py-5 font-sans text-[12.5px] leading-relaxed whitespace-pre-wrap text-muted-foreground">
          {text || "…"}
        </pre>
      </div>

      {/* The one decision stays reachable however far the document is scrolled. */}
      <div className="sticky bottom-0 border-t border-border/80 bg-background/95 backdrop-blur">
        <div className="mx-auto flex w-full max-w-[42rem] flex-wrap items-center justify-between gap-3 px-8 py-3">
          <label className="flex min-w-0 cursor-pointer items-start gap-2.5">
            <Checkbox checked={agreed} onCheckedChange={(v) => setAgreed(v === true)} className="mt-0.5" />
            <span className={cn("text-[13px] leading-snug", agreed && "text-foreground")}>{t("terms_agree")}</span>
          </label>
          <Button disabled={!agreed || accepting} onClick={() => void accept()}>
            {t("accept")}
          </Button>
        </div>
      </div>
    </div>
  )
}
