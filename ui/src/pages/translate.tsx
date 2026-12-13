import * as React from "react"
import { AppWindow, ArrowRight, Captions, Mic, MonitorSpeaker } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty"
import { Disclosure, PageHeader, Section } from "@/components/page-header"
import { SettingRow, SettingsCard } from "@/components/settings-field"
import { InlineSelect, TextArea, Toggle } from "@/components/controls"
import { useStore } from "@/app/store"
import { setupState } from "@/lib/setup"
import { SOURCE_LANGS, TARGET_ONLY_LANGS, translationLang } from "@/lib/i18n"
import { clock, fill, parseGlossary } from "@/lib/format"
import { SPEAKER_COLORS } from "@/lib/overlay"
import { cn } from "@/lib/utils"
import type { Entry, SourceKind } from "@/lib/types"

const SOURCE_OPTIONS: { value: SourceKind; labelKey: string; icon: React.ElementType }[] = [
  { value: "system", labelKey: "system", icon: MonitorSpeaker },
  { value: "app", labelKey: "app_audio", icon: AppWindow },
  { value: "mic", labelKey: "mic", icon: Mic },
]

/** Radix selects cannot use "" as an item value; this sentinel means "no fixed language". */
const AUTO = "__auto"

/** A field label without its parenthesized hint; ja and zh use a full-width parenthesis. */
const shortLabel = (label: string) => label.split(/\s*[（(]/)[0]

export function TranslatePage() {
  const { i18n, snapshot, commit, history, apps, refreshApps, toast } = useStore()
  const { t } = i18n
  const s = snapshot.settings
  const { ready } = setupState(snapshot)
  const macSystem = s.source.kind === "system" && snapshot.platform === "macos"

  const langOptions = React.useMemo(
    () => Object.entries(SOURCE_LANGS).map(([value, label]) => ({ value, label })),
    [],
  )
  const targetOptions = React.useMemo(
    () => Object.entries(TARGET_ONLY_LANGS).map(([value, label]) => ({ value, label })),
    [],
  )

  const deviceOptions = React.useMemo(() => {
    if (s.source.kind === "app") {
      const list = apps.map(([id, label]) => ({ value: id, label }))
      // A saved app that is not running now stays selectable, so the choice survives until it is back.
      if (s.source.device && !apps.some(([id]) => id === s.source.device)) {
        list.push({ value: s.source.device, label: s.source.device })
      }
      return list
    }
    const names = s.source.kind === "system" ? snapshot.devices.outputs : snapshot.devices.inputs
    return names.map((d) => ({ value: d, label: d }))
  }, [apps, s.source.device, s.source.kind, snapshot.devices])

  const sourceNote =
    s.source.kind === "app" ? t("app_audio_note") : macSystem ? t("system_audio_note") : undefined
  const formLabel = s.session.form ? t(s.session.form) : t("form_default")
  const tuningSummary = [
    formLabel,
    s.session.topic ? shortLabel(t("topic")) : null,
    s.session.glossary?.length ? `${shortLabel(t("glossary"))} ${s.session.glossary.length}` : null,
  ]
    .filter(Boolean)
    .join(" · ")

  return (
    <>
      <PageHeader
        title={t("home")}
        description={t("source_hint")}
        badge={
          snapshot.running ? (
            <Badge variant="outline" className="gap-1.5 font-normal text-live">
              <span className="size-1.5 animate-pulse rounded-full bg-live" />
              {t("live")}
            </Badge>
          ) : ready ? (
            <Badge variant="secondary" className="font-normal text-muted-foreground">
              {t("ready")}
            </Badge>
          ) : undefined
        }
      />

      {/* The session board: what goes in on the left, what comes out on the right. Everything
          the page is about is readable here before touching a control. */}
      <div className="mb-10 overflow-hidden rounded-2xl border border-border/80 bg-card">
        <div className="grid sm:grid-cols-[1.15fr_3.75rem_1fr]">
          <div className="px-5 py-5">
            <p className="text-[12px] font-semibold tracking-[0.04em] text-muted-foreground uppercase">
              {t("input")}
            </p>
            <div
              role="radiogroup"
              aria-label={t("source")}
              className="mt-3 grid gap-1.5"
            >
              {SOURCE_OPTIONS.map(({ value, labelKey, icon: Icon }) => {
                const on = value === s.source.kind
                return (
                  <button
                    key={value}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    onClick={() => {
                      if (on) return
                      void commit((d) => {
                        d.source = { kind: value, device: null }
                      })
                    }}
                    className={cn(
                      "flex items-center gap-2.5 rounded-lg border p-2.5 text-left transition-colors outline-none",
                      "focus-visible:ring-[3px] focus-visible:ring-ring/50",
                      on
                        ? "border-ring/35 bg-accent text-foreground"
                        : "border-border/70 text-muted-foreground hover:bg-accent/40 hover:text-foreground",
                    )}
                  >
                    <Icon className="size-4" strokeWidth={on ? 2.2 : 1.9} />
                    <span className="text-[12px] leading-none font-medium">{t(labelKey)}</span>
                  </button>
                )
              })}
            </div>

            <div className="mt-4 grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-2.5 gap-y-2">
              <span className="text-[12.5px] text-muted-foreground">
                {s.source.kind === "app" ? t("app") : t("device")}
              </span>
              {s.source.kind === "app" ? (
                <InlineSelect
                  ariaLabel={t("app")}
                  value={s.source.device}
                  placeholder={t("choose_app")}
                  onChange={(v) => void commit((d) => (d.source.device = v))}
                  onOpenChange={(open) => {
                    if (open) void refreshApps()
                  }}
                  options={deviceOptions}
                  className="w-full min-w-0"
                />
              ) : macSystem ? (
                <Badge variant="secondary" className="justify-self-start font-normal">
                  {t("system")}
                </Badge>
              ) : (
                <InlineSelect
                  ariaLabel={t("device")}
                  value={s.source.device ?? AUTO}
                  onChange={(v) => void commit((d) => (d.source.device = v === AUTO ? null : v))}
                  options={[{ value: AUTO, label: t("default_dev") }, ...deviceOptions]}
                  className="w-full min-w-0"
                />
              )}
              <span className="text-[12.5px] text-muted-foreground">{t("src_lang")}</span>
              <InlineSelect
                ariaLabel={t("src_lang")}
                value={s.session.source_lang ?? AUTO}
                onChange={(v) => void commit((d) => (d.session.source_lang = v === AUTO ? null : v))}
                options={[{ value: AUTO, label: t("auto") }, ...langOptions]}
                className="w-full min-w-0"
              />
            </div>

            {sourceNote && (
              <p className="mt-3 text-[12px] leading-relaxed text-muted-foreground/80">{sourceNote}</p>
            )}
          </div>

          {/* One continuous rule, broken once by the arrow. A full-height divider with a badge
              dropped on top reads as two competing graphics; this reads as a single flow. */}
          <div className="hidden flex-col items-center py-5 sm:flex" aria-hidden>
            <span className="w-px flex-1 bg-border/60" />
            <span className="my-2 grid size-7 shrink-0 place-items-center rounded-full border border-border/70 bg-card text-muted-foreground">
              <ArrowRight className="size-3.5" />
            </span>
            <span className="w-px flex-1 bg-border/60" />
          </div>

          <div className="border-t border-border/60 px-5 py-5 sm:border-t-0">
            <p className="text-[12px] font-semibold tracking-[0.04em] text-muted-foreground uppercase">
              {t("tgt_lang")}
            </p>
            <InlineSelect
              ariaLabel={t("tgt_lang")}
              value={s.session.target_lang}
              onChange={(v) => void commit((d) => (d.session.target_lang = v))}
              options={targetOptions}
              className="mt-2.5 h-10 w-full max-w-none justify-between px-3 text-[15px] font-semibold"
            />
            <div className="mt-4">
              <p className="text-[12px] text-muted-foreground">{t("alt_lang")}</p>
              <InlineSelect
                ariaLabel={t("alt_lang")}
                value={s.session.alt_target_lang}
                onChange={(v) => void commit((d) => (d.session.alt_target_lang = v))}
                options={targetOptions}
                className="mt-1 w-full max-w-none"
              />
            </div>
          </div>
        </div>

        {snapshot.running && (
          <p className="border-t border-border/60 px-5 py-2.5 text-[12px] text-muted-foreground">
            {t("input_restart_note")}
          </p>
        )}
      </div>

      <Section>
        <Disclosure title={t("tuning")} summary={tuningSummary}>
          <div>
              <SettingRow label={t("form")}>
                <InlineSelect
                  ariaLabel={t("form")}
                  value={s.session.form ?? AUTO}
                  onChange={(v) =>
                    void commit((d) => (d.session.form = v === AUTO ? null : (v as "plain" | "polite")))
                  }
                  options={[
                    { value: AUTO, label: t("form_default") },
                    { value: "plain", label: t("plain") },
                    { value: "polite", label: t("polite") },
                  ]}
                />
              </SettingRow>
              <SettingRow label={t("context")}>
                <Toggle
                  ariaLabel={t("context")}
                  checked={s.session.use_context}
                  onChange={(v) => void commit((d) => (d.session.use_context = v))}
                />
              </SettingRow>
              {snapshot.diarize_build && (
                <SettingRow label={t("diarize")}>
                  <Toggle
                    ariaLabel={t("diarize")}
                    checked={s.diarize}
                    onChange={(v) => void commit((d) => (d.diarize = v))}
                  />
                </SettingRow>
              )}
              <TextSetting
                id="topic"
                label={t("topic")}
                placeholder={t("topic_ph")}
                value={s.session.topic}
                onCommit={(v) => void commit((d) => (d.session.topic = v))}
              />
              <div className="py-3.5">
                <label htmlFor="glossary" className="text-[13.5px] font-medium">
                  {shortLabel(t("glossary"))}
                </label>
                <p className="mt-0.5 mb-2 text-[12.5px] text-muted-foreground">{t("glossary_hint")}</p>
                <GlossarySetting
                  value={(s.session.glossary ?? []).map(([a, b]) => `${a}=${b}`).join("\n")}
                  onCommit={(text) => {
                    const { pairs, skipped } = parseGlossary(text)
                    if (skipped) toast(fill(t("glossary_skipped"), { n: skipped }), "warn")
                    void commit((d) => (d.session.glossary = pairs))
                  }}
                />
              </div>
          </div>
        </Disclosure>
      </Section>

      <Section>
        <SettingsCard>
          <TextSetting
            id="hotkey"
            label={t("hotkey")}
            placeholder="CmdOrCtrl+Shift+T"
            value={s.hotkey}
            onCommit={(v) => void commit((d) => (d.hotkey = v))}
          />
        </SettingsCard>
      </Section>

      <Section title={t("section_recent")}>
        <RecentSubtitles entries={history.slice(-6).reverse()} />
      </Section>
    </>
  )
}

/** Free text is saved when the field loses focus, not on every keystroke. */
function TextSetting({
  id,
  label,
  placeholder,
  value,
  onCommit,
}: {
  id: string
  label: string
  placeholder: string
  value: string
  onCommit: (v: string) => void
}) {
  const [draft, setDraft] = React.useState(value)
  React.useEffect(() => setDraft(value), [value])
  return (
    <div className="border-b border-border/60 py-3.5 last:border-b-0">
      <label htmlFor={id} className="text-[13.5px] font-medium">
        {label}
      </label>
      <input
        id={id}
        type="text"
        value={draft}
        placeholder={placeholder}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={() => draft !== value && onCommit(draft)}
        onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
        className="mt-2 h-8 w-full rounded-md border border-border/80 bg-card px-2.5 text-[13px] outline-none transition-[border-color,box-shadow] placeholder:text-muted-foreground/70 focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/40"
      />
    </div>
  )
}

function GlossarySetting({ value, onCommit }: { value: string; onCommit: (v: string) => void }) {
  const { i18n } = useStore()
  const [draft, setDraft] = React.useState(value)
  // Keep what was typed when it is what got saved, so the lines that could not be saved stay there to fix.
  React.useEffect(() => {
    setDraft((d) => (parseGlossary(d).pairs.map(([a, b]) => `${a}=${b}`).join("\n") === value ? d : value))
  }, [value])
  return (
    <TextArea
      ariaLabel={shortLabel(i18n.t("glossary"))}
      value={draft}
      onChange={setDraft}
      onBlur={() => draft !== value && onCommit(draft)}
    />
  )
}

function RecentSubtitles({ entries }: { entries: Entry[] }) {
  const { i18n, snapshot } = useStore()
  const { t } = i18n
  const session = snapshot.settings.session
  if (!entries.length) {
    return (
      <Empty className="border border-dashed border-border/80 bg-card/40 py-10">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <Captions className="size-5 text-muted-foreground" />
          </EmptyMedia>
          <EmptyTitle className="text-[14px]">{t("history_empty_title")}</EmptyTitle>
          <EmptyDescription>{t("history_empty_desc")}</EmptyDescription>
        </EmptyHeader>
      </Empty>
    )
  }
  return (
    <SettingsCard>
      <ol className="divide-y divide-border/60">
        {entries.map((e, i) => (
          <li key={`${e.start_ms}-${i}`} className="flex gap-4 py-3">
            <span className="w-9 shrink-0 pt-0.5 font-mono text-[12px] tabular-nums text-muted-foreground/70">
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
    </SettingsCard>
  )
}

/** The speaker as exported text names them ("A", "B", …), on their overlay color. */
export function SpeakerMark({ speaker }: { speaker?: number }) {
  if (speaker == null) return null
  const round = Math.floor(speaker / 26)
  return (
    <span
      className="mr-1.5 inline-block rounded px-1 align-[1px] text-[12px] leading-4 font-semibold text-black ring-1 ring-black/15 ring-inset"
      // shortcut: history keeps the speaker, not the overlay's color slot; the two differ only after speakers merge
      // or more than six talk, so record the slot in history if that matters.
      style={{ backgroundColor: SPEAKER_COLORS[speaker % SPEAKER_COLORS.length] }}
    >
      {String.fromCharCode(65 + (speaker % 26)) + (round ? round : "")}
    </span>
  )
}
