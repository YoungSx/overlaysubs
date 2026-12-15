import * as React from "react"
import { Crosshair, Undo2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Disclosure, PageHeader, Section } from "@/components/page-header"
import { SettingRow, SettingsCard } from "@/components/settings-field"
import { ColorField, CopyValue, InlineSelect, Segmented, SliderField, Toggle } from "@/components/controls"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { useStore } from "@/app/store"
import { invoke } from "@/lib/bridge"
import { DOCK_EDGE_CHOICES, DOCK_VISIBLE_LINES, OVERLAY_DEFAULTS, OVERLAY_LIMITS, OVERLAY_WEIGHTS, rgba } from "@/lib/overlay"
import type { DockSpec, OverlayConfig } from "@/lib/types"

export function SubtitlesPage() {
  const { i18n, snapshot, commit, commitLive, run, toast, sourceUrl } = useStore()
  const { t } = i18n
  const cfg = snapshot.settings.overlay as OverlayConfig
  const dock = snapshot.settings.dock
  const docked = dock.edge !== "none"

  // The store re-measures a pinned bar after every change, so an appearance drag keeps the strip
  // the height its text needs.
  const live = (key: keyof OverlayConfig) => (value: number | string | boolean) =>
    commitLive((d) => {
      ;(d.overlay as Record<string, unknown>)[key] = value
    })

  // The store re-measures the bar's height for the new edge; the height it holds while floating
  // is unused, and is replaced as soon as the bar is pinned again.
  const setEdge = (edge: DockSpec["edge"]) => void commit((d) => (d.dock = { ...d.dock, edge }))

  return (
    <>
      <PageHeader
        title={t("overlay")}
        description={t("preview_hint")}
        actions={
          <>
            <Tooltip>
              {/* A bar has no spot of its own to reset: disabled, with the reason on hover. */}
              <TooltipTrigger asChild>
                <span className="inline-flex">
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={docked}
                    onClick={() =>
                      void run("overlay-reset", async () => {
                        await invoke("reset_overlay_position")
                        toast(t("position_reset"))
                      })
                    }
                  >
                    <Crosshair className="size-3.5" />
                    {t("reset_position")}
                  </Button>
                </span>
              </TooltipTrigger>
              {docked && <TooltipContent>{t("dock_release_first")}</TooltipContent>}
            </Tooltip>
            <Button
              size="sm"
              variant="ghost"
              onClick={() =>
                void commit(
                  (d) => {
                    // Click-through is an interaction setting, not a look, so resetting keeps it.
                    const { clickThrough } = d.overlay as OverlayConfig
                    d.overlay = { ...OVERLAY_DEFAULTS, clickThrough }
                  },
                  { toast: t("appearance_reset") },
                )
              }
            >
              <Undo2 className="size-3.5" />
              {t("reset_appearance")}
            </Button>
          </>
        }
      />

      <div className="mb-8">
        <OverlayPreview />
      </div>

      <Section title={t("dock_section")}>
        <SettingsCard>
          <SettingRow
            label={t("dock")}
            description={snapshot.platform === "windows" ? t("dock_note") : t("dock_unsupported")}
            align="start"
          >
            {snapshot.platform === "windows" ? (
              <Segmented
                ariaLabel={t("dock")}
                value={dock.edge}
                onChange={(v) => setEdge(v as DockSpec["edge"])}
                options={DOCK_EDGE_CHOICES.map((e) => ({ value: e, label: t(`dock_${e}`) }))}
              />
            ) : (
              <span className="text-[13px] text-muted-foreground">{t("dock_none")}</span>
            )}
          </SettingRow>
          {docked && (
            <SettingRow label={t("dock_height")} description={t("dock_height_hint")}>
              {/* A readout, not a setting: the bar is measured from the caption it holds, so it
                  cannot be stretched into a second, worse floating window. */}
              <span className="font-mono text-[12px] tabular-nums text-muted-foreground">{dock.height}px</span>
            </SettingRow>
          )}
        </SettingsCard>
      </Section>

      <Section title={t("appearance")}>
        <SettingsCard>
          <SettingRow label={t("font_size")}>
            <SliderField
              ariaLabel={t("font_size")}
              value={cfg.fontSize}
              min={OVERLAY_LIMITS.fontSize[0]}
              max={OVERLAY_LIMITS.fontSize[1]}
              step={1}
              format={(v) => `${v}px`}
              onChange={live("fontSize")}
            />
          </SettingRow>
          <SettingRow label={t("text_color")}>
            <ColorField
              ariaLabel={t("text_color")}
              value={cfg.color}
              onChange={(v) => commitLive((d) => ((d.overlay as OverlayConfig).color = v))}
            />
          </SettingRow>
          <SettingRow label={t("font")}>
            <InlineSelect
              ariaLabel={t("font")}
              value={cfg.font}
              onChange={(v) => commitLive((d) => ((d.overlay as OverlayConfig).font = v))}
              options={FONTS}
              className="max-w-[13rem]"
            />
          </SettingRow>
          <SettingRow label={t("font_weight")}>
            <Segmented
              ariaLabel={t("font_weight")}
              value={String(cfg.fontWeight)}
              onChange={(v) => commitLive((d) => ((d.overlay as OverlayConfig).fontWeight = Number(v)))}
              options={OVERLAY_WEIGHTS.map((w) => ({ value: String(w), label: t(WEIGHT_KEYS[w]) }))}
            />
          </SettingRow>
          <SettingRow label={t("line_height")}>
            <SliderField
              ariaLabel={t("line_height")}
              value={cfg.lineHeight}
              min={OVERLAY_LIMITS.lineHeight[0]}
              max={OVERLAY_LIMITS.lineHeight[1]}
              step={0.05}
              format={(v) => v.toFixed(2)}
              onChange={live("lineHeight")}
            />
          </SettingRow>
        </SettingsCard>
      </Section>

      <Section>
        <div className="space-y-2">
          <Disclosure
            title={t("group_caption")}
            summary={`${cfg.capBgColor.toUpperCase()} · ${Math.round(cfg.capOpacity * 100)}%`}
          >
            <SettingRow label={t("cap_bg_color")}>
              <ColorField
                ariaLabel={t("cap_bg_color")}
                value={cfg.capBgColor}
                onChange={(v) => commitLive((d) => ((d.overlay as OverlayConfig).capBgColor = v))}
              />
            </SettingRow>
            <SettingRow label={t("cap_bg_opacity")}>
              <SliderField
                ariaLabel={t("cap_bg_opacity")}
                value={cfg.capOpacity}
                min={OVERLAY_LIMITS.capOpacity[0]}
                max={OVERLAY_LIMITS.capOpacity[1]}
                step={0.01}
                format={(v) => `${Math.round(v * 100)}%`}
                onChange={live("capOpacity")}
              />
            </SettingRow>
          </Disclosure>

          <Disclosure
            title={t("group_overlay")}
            summary={`${cfg.bgColor.toUpperCase()} · ${Math.round(cfg.bgOpacity * 100)}%`}
          >
            <SettingRow label={t("overlay_bg_color")}>
              <ColorField
                ariaLabel={t("overlay_bg_color")}
                value={cfg.bgColor}
                onChange={(v) => commitLive((d) => ((d.overlay as OverlayConfig).bgColor = v))}
              />
            </SettingRow>
            <SettingRow label={t("overlay_bg_opacity")}>
              <SliderField
                ariaLabel={t("overlay_bg_opacity")}
                value={cfg.bgOpacity}
                min={OVERLAY_LIMITS.bgOpacity[0]}
                max={OVERLAY_LIMITS.bgOpacity[1]}
                step={0.01}
                format={(v) => `${Math.round(v * 100)}%`}
                onChange={live("bgOpacity")}
              />
            </SettingRow>
          </Disclosure>

          <Disclosure
            title={t("group_source")}
            summary={cfg.showSource ? `${cfg.srcSize}px · ${cfg.srcColor.toUpperCase()}` : undefined}
          >
            <SettingRow label={t("show_source")}>
              <Toggle
                ariaLabel={t("show_source")}
                checked={cfg.showSource}
                onChange={(v) => commitLive((d) => ((d.overlay as OverlayConfig).showSource = v))}
              />
            </SettingRow>
            <SettingRow label={t("src_size")} className={cfg.showSource ? undefined : "opacity-45"}>
              <SliderField
                ariaLabel={t("src_size")}
                value={cfg.srcSize}
                min={OVERLAY_LIMITS.srcSize[0]}
                max={OVERLAY_LIMITS.srcSize[1]}
                step={1}
                format={(v) => `${v}px`}
                onChange={live("srcSize")}
              />
            </SettingRow>
            <SettingRow label={t("src_color")} className={cfg.showSource ? undefined : "opacity-45"}>
              <ColorField
                ariaLabel={t("src_color")}
                value={cfg.srcColor}
                onChange={(v) => commitLive((d) => ((d.overlay as OverlayConfig).srcColor = v))}
              />
            </SettingRow>
          </Disclosure>

          <Disclosure
            title={t("group_layout")}
            summary={`${t(`align_${cfg.align}`)} · ${t(`valign_${cfg.vAlign}`)} · ${cfg.lines}`}
          >
            <SettingRow label={t("align")}>
              <Segmented
                ariaLabel={t("align")}
                value={cfg.align}
                onChange={(v) => commitLive((d) => ((d.overlay as OverlayConfig).align = v))}
                options={[
                  { value: "left", label: t("align_left") },
                  { value: "center", label: t("align_center") },
                  { value: "right", label: t("align_right") },
                ]}
              />
            </SettingRow>
            <SettingRow label={t("valign")}>
              <Segmented
                ariaLabel={t("valign")}
                value={cfg.vAlign}
                onChange={(v) => commitLive((d) => ((d.overlay as OverlayConfig).vAlign = v))}
                options={[
                  { value: "top", label: t("valign_top") },
                  { value: "center", label: t("valign_center") },
                  { value: "bottom", label: t("valign_bottom") },
                ]}
              />
            </SettingRow>
            <SettingRow label={t("lines")}>
              <SliderField
                ariaLabel={t("lines")}
                value={cfg.lines}
                min={OVERLAY_LIMITS.lines[0]}
                max={OVERLAY_LIMITS.lines[1]}
                step={1}
                format={(v) => String(v)}
                onChange={live("lines")}
              />
            </SettingRow>
            <SettingRow label={t("linger")}>
              <SliderField
                ariaLabel={t("linger")}
                value={cfg.linger}
                min={OVERLAY_LIMITS.linger[0]}
                max={OVERLAY_LIMITS.linger[1]}
                step={1}
                format={(v) => `${v}s`}
                onChange={live("linger")}
              />
            </SettingRow>
          </Disclosure>

          <Disclosure title={t("browser_source_section")} summary={snapshot.settings.browser_source ? sourceUrl : undefined}>
            <p className="border-b border-border/60 py-3 text-[12px] leading-relaxed text-muted-foreground">
              {t("browser_source_note")}
            </p>
            <SettingRow label={t("browser_source_enable")}>
              <Toggle
                ariaLabel={t("browser_source_enable")}
                checked={snapshot.settings.browser_source}
                onChange={(v) => void commit((d) => (d.browser_source = v))}
              />
            </SettingRow>
            {snapshot.settings.browser_source && (
              <>
                <SettingRow label={t("browser_source_port")} description={t("port_hint")}>
                  <PortField />
                </SettingRow>
                <SettingRow label={t("browser_source_url")}>
                  <CopyValue
                    value={sourceUrl}
                    copyLabel={t("copy")}
                    onCopy={() => {
                      void navigator.clipboard.writeText(sourceUrl)
                      toast(t("copied"))
                    }}
                  />
                </SettingRow>
              </>
            )}
          </Disclosure>
        </div>
      </Section>
    </>
  )
}

const WEIGHT_KEYS: Record<number, string> = {
  400: "weight_normal",
  500: "weight_medium",
  600: "weight_semibold",
  700: "weight_bold",
}

const FONTS = [
  { value: "system-ui, sans-serif", label: "System Sans" },
  { value: "Georgia, serif", label: "Georgia" },
  { value: '"Times New Roman", serif', label: "Times New Roman" },
  { value: '"Meiryo", "Hiragino Sans", sans-serif', label: "Meiryo / Hiragino" },
  { value: '"Noto Sans JP", sans-serif', label: "Noto Sans JP" },
  { value: "ui-monospace, monospace", label: "Monospace" },
]

/** The port is typed, not dragged; it is committed on blur or Enter so a half-typed number never saves. */
function PortField() {
  const { i18n, snapshot, commit, toast } = useStore()
  const [draft, setDraft] = React.useState(String(snapshot.settings.browser_source_port))
  React.useEffect(() => setDraft(String(snapshot.settings.browser_source_port)), [snapshot.settings.browser_source_port])
  const save = () => {
    const n = Number(draft)
    if (!Number.isInteger(n) || n < 1024 || n > 65535) {
      toast(i18n.t("invalid_number"), "error")
      setDraft(String(snapshot.settings.browser_source_port))
      return
    }
    if (n !== snapshot.settings.browser_source_port) void commit((d) => (d.browser_source_port = n))
  }
  return (
    <input
      type="number"
      min={1024}
      max={65535}
      value={draft}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={save}
      onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
      aria-label={i18n.t("browser_source_port")}
      className="h-8 w-24 rounded-md border border-border/80 bg-card px-2.5 font-mono text-[12.5px] tabular-nums outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/40"
    />
  )
}

/**
 * A live sample of the caption stack, drawn with the same values the overlay uses. It is a
 * preview, not the overlay window: it never covers the screen and it works before translation
 * has ever run. Pinned to an edge, it shows the strip the way the bar will: two captions against
 * the screen edge, on a checkerboard that stands in for the desktop.
 */
function OverlayPreview() {
  const { i18n, snapshot } = useStore()
  const { t } = i18n
  const cfg = snapshot.settings.overlay as OverlayConfig
  const dock = snapshot.settings.dock
  const docked = dock.edge !== "none"
  const lines = [
    { src: t("preview_src_1"), tr: t("preview_tr_1") },
    { src: t("preview_src_2"), tr: t("preview_tr_2") },
  ].slice(docked ? -DOCK_VISIBLE_LINES : -cfg.lines)
  const plateAlign = cfg.align === "left" ? "items-start text-left" : cfg.align === "right" ? "items-end text-right" : "items-center text-center"
  // A bar stacks away from the edge it is pinned to; the floating overlay follows its own setting.
  const justify = docked
    ? dock.edge === "top"
      ? "justify-start"
      : "justify-end"
    : cfg.vAlign === "top"
      ? "justify-start"
      : cfg.vAlign === "center"
        ? "justify-center"
        : "justify-end"

  return (
    <div className="overflow-hidden rounded-xl border border-border/80">
      <div className="flex items-center justify-between border-b border-border/60 bg-card px-4 py-2">
        <span className="text-[12px] font-semibold tracking-[0.04em] text-muted-foreground uppercase">
          {t("preview_title")}
        </span>
        <span className="font-mono text-[12px] tabular-nums text-muted-foreground/70">
          {`${docked ? DOCK_VISIBLE_LINES : cfg.lines} × ${cfg.fontSize}px`}
        </span>
      </div>
      <div
        className={`relative flex flex-col ${docked ? "" : "p-3"}`}
        style={{
          backgroundColor: rgba(cfg.bgColor, cfg.bgOpacity),
          // A checkerboard stands in for whatever is behind the overlay on screen.
          backgroundImage:
            "linear-gradient(45deg, rgb(0 0 0 / 0.045) 25%, transparent 25%, transparent 75%, rgb(0 0 0 / 0.045) 75%), linear-gradient(45deg, rgb(0 0 0 / 0.045) 25%, transparent 25%, transparent 75%, rgb(0 0 0 / 0.045) 75%)",
          backgroundSize: "16px 16px",
          backgroundPosition: "0 0, 8px 8px",
          // The bar is exactly as tall as the window Rust pins, with the padding the overlay page
          // gives it there, so the strip reads at its real size.
          ...(docked ? { height: `${dock.height}px`, padding: "8px 12px" } : { minHeight: "11rem" }),
        }}
      >
        <div className={`flex flex-1 flex-col gap-1.5 ${justify}`}>
          {lines.map((l, i) => (
            <div
              key={i}
              className={`flex flex-col ${plateAlign}`}
              style={{
                backgroundColor: rgba(cfg.capBgColor, cfg.capOpacity),
                borderRadius: 8,
                padding: "4px 14px",
                maxWidth: "100%",
                // Both lines take the font and shadow from the caption, as on the overlay.
                fontFamily: cfg.font,
                textShadow: "0 1px 3px #000",
                // The bar centres its plates on the strip, as the caption band does.
                ...(docked ? { alignSelf: "center", alignItems: "center", textAlign: "center" } : null),
              }}
            >
              {cfg.showSource && (
                <span
                  lang={t("preview_src_lang")}
                  style={{
                    color: cfg.srcColor,
                    fontSize: cfg.srcSize,
                    lineHeight: cfg.lineHeight,
                  }}
                >
                  {l.src}
                </span>
              )}
              <span
                style={{
                  color: cfg.color,
                  fontSize: cfg.fontSize,
                  fontWeight: cfg.fontWeight,
                  lineHeight: cfg.lineHeight,
                }}
              >
                {l.tr}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
