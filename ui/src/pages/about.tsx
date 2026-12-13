import * as React from "react"
import { Copy, ExternalLink, FileDown, RefreshCw, Star } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Spinner } from "@/components/ui/spinner"
import { Badge } from "@/components/ui/badge"
import { Disclosure, PageHeader, Section } from "@/components/page-header"
import { SettingRow, SettingsCard } from "@/components/settings-field"
import { Segmented, Toggle } from "@/components/controls"
import { useStore } from "@/app/store"
import { invoke } from "@/lib/bridge"
import { save as saveDialog } from "@tauri-apps/plugin-dialog"

const APP_VERSION = __APP_VERSION__

export function AboutPage() {
  const { i18n, snapshot, commit, run, busy, toast, update, checkUpdate } = useStore()
  const { t } = i18n
  const [termsLang, setTermsLang] = React.useState<"en" | "ja">(snapshot.settings.ui_lang === "ja" ? "ja" : "en")
  const [terms, setTerms] = React.useState("")
  const [log, setLog] = React.useState("")
  const [logLoaded, setLogLoaded] = React.useState(false)

  const loadTerms = React.useCallback(async () => {
    setTerms(await invoke("terms_text", { lang: termsLang }).catch(() => ""))
  }, [termsLang])
  const loadLog = React.useCallback(async () => {
    setLog(await invoke("read_log").catch(() => ""))
    setLogLoaded(true)
  }, [])
  // The newest lines are at the end: show them when the log loads or the section opens.
  const logView = React.useCallback(
    (el: HTMLPreElement | null) => {
      if (el && log) el.scrollTop = el.scrollHeight
    },
    [log],
  )

  React.useEffect(() => {
    void loadTerms()
  }, [loadTerms])
  React.useEffect(() => {
    void loadLog()
  }, [loadLog])

  return (
    <>
      <PageHeader
        title={t("about")}
        description={t("about_intro")}
        badge={
          <Badge variant="outline" className="font-mono text-[12px] font-normal">
            {t("version")} {APP_VERSION}
          </Badge>
        }
        actions={
          <Button
            size="sm"
            variant="outline"
            onClick={() =>
              void invoke("open_url", { url: "https://github.com/sp-yduck/overlaysubs" }).catch((e) =>
                toast(i18n.errText(e), "error"),
              )
            }
          >
            <Star className="size-3.5" />
            GitHub
            <ExternalLink className="size-3 text-muted-foreground" />
          </Button>
        }
      />

      <Section>
        <SettingsCard>
          <SettingRow label="PLaMo 3 Translate" description={<span className="[&_a]:underline [&_a]:underline-offset-2 [&_a]:hover:text-foreground" dangerouslySetInnerHTML={{ __html: t("about_plamo_license") }} />} align="start">
            <Badge variant="secondary" className="font-normal">
              Built with PLaMo
            </Badge>
          </SettingRow>
          <SettingRow label="whisper.cpp · Silero VAD" description="MIT">
            <span />
          </SettingRow>
        </SettingsCard>
      </Section>

      <Section title={t("updates")}>
        <SettingsCard>
          <SettingRow label={t("auto_update")} description={t("auto_update_note")}>
            <Toggle
              ariaLabel={t("auto_update")}
              checked={snapshot.settings.auto_update}
              onChange={(v) => void commit((d) => (d.auto_update = v))}
            />
          </SettingRow>
          <SettingRow
            label={t("version")}
            description={update ? `${update.current} → ${update.latest}` : t("no_update")}
          >
            <Button
              size="sm"
              variant="outline"
              disabled={busy.has("update-check")}
              onClick={() => void run("update-check", () => checkUpdate(true))}
            >
              {busy.has("update-check") ? <Spinner /> : <RefreshCw className="size-3.5" />}
              {t("update_check")}
            </Button>
          </SettingRow>
        </SettingsCard>
      </Section>

      {/* Reference material, not settings: readable on demand, never in the way. */}
      <Section>
        <div className="space-y-2">
          <Disclosure title={t("logs")}>
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/60 py-2.5">
              <p className="max-w-[52ch] text-[12px] leading-relaxed text-muted-foreground">{t("logs_intro")}</p>
              <div className="flex shrink-0 items-center gap-1">
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() =>
                    void run("log-copy", async () => {
                      const text = await invoke("read_log")
                      setLog(text)
                      await navigator.clipboard.writeText(text)
                      toast(t("copied"))
                    })
                  }
                >
                  <Copy className="size-3.5" />
                  {t("copy")}
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() =>
                    void run("log-save", async () => {
                      const path = await saveDialog({
                        defaultPath: "overlaysubs-log.txt",
                        filters: [{ name: "txt", extensions: ["txt"] }],
                      })
                      if (!path) return
                      await invoke("save_log", { path })
                      toast(t("exported"))
                    })
                  }
                >
                  <FileDown className="size-3.5" />
                  {t("log_save")}
                </Button>
                <Button size="sm" variant="ghost" onClick={() => void loadLog()}>
                  <RefreshCw className="size-3.5" />
                  {t("log_reload")}
                </Button>
              </div>
            </div>
            <pre
              ref={logView}
              className="page-scroll my-3 max-h-72 overflow-auto rounded-lg bg-muted/50 p-4 font-mono text-[12px] leading-relaxed whitespace-pre-wrap text-muted-foreground">
              {logLoaded && !log ? t("log_empty") : log || "…"}
            </pre>
          </Disclosure>

          <Disclosure title={t("terms")} summary={termsLang === "ja" ? "日本語" : "English"}>
            <div className="flex justify-end border-b border-border/60 py-2.5">
              <Segmented
                ariaLabel={t("language")}
                value={termsLang}
                onChange={setTermsLang}
                options={[
                  { value: "en", label: "English" },
                  { value: "ja", label: "日本語" },
                ]}
              />
            </div>
            <pre className="page-scroll my-3 max-h-72 overflow-auto rounded-lg bg-muted/50 p-4 font-sans text-[12px] leading-relaxed whitespace-pre-wrap text-muted-foreground">
              {terms || "…"}
            </pre>
          </Disclosure>
        </div>
      </Section>
    </>
  )
}
