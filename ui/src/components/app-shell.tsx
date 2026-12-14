import * as React from "react"
import { ChevronDown, CircleAlert, CircleStop, Globe, History, Info, Languages, Monitor, MonitorPlay, Moon, MousePointerClick, Play, SlidersHorizontal, Sun } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Kbd } from "@/components/ui/kbd"
import { Switch } from "@/components/ui/switch"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { UI_LANGS } from "@/lib/i18n"
import { ariaHotkey, prettyHotkey, setupState } from "@/lib/setup"
import { cn } from "@/lib/utils"
import { useStore, type Page } from "@/app/store"
import { TranslatePage } from "@/pages/translate"
import { ModelsPage } from "@/pages/models"
import { SubtitlesPage } from "@/pages/subtitles"
import { HistoryPage } from "@/pages/history"
import { AboutPage } from "@/pages/about"
import { UpdateBanner } from "@/components/update-banner"
import { SetupNotice } from "@/components/setup-notice"
import { invoke } from "@/lib/bridge"
import type { OverlayConfig, Settings } from "@/lib/types"
import appIcon from "@/assets/app-icon.png"

const NAV: { page: Page; icon: React.ElementType; key: string }[] = [
  { page: "translate", icon: Languages, key: "nav_home" },
  { page: "models", icon: SlidersHorizontal, key: "nav_models" },
  { page: "subtitles", icon: MonitorPlay, key: "nav_overlay" },
  { page: "history", icon: History, key: "nav_history" },
  { page: "about", icon: Info, key: "nav_about" },
]

// Radix radio values are strings, so each choice is keyed by its label key.
const THEMES: { value: Settings["theme"]; key: string; icon: React.ElementType }[] = [
  { value: null, key: "theme_system", icon: Monitor },
  { value: "light", key: "theme_light", icon: Sun },
  { value: "dark", key: "theme_dark", icon: Moon },
]

const PAGES: Record<Page, React.ComponentType> = {
  translate: TranslatePage,
  models: ModelsPage,
  subtitles: SubtitlesPage,
  history: HistoryPage,
  about: AboutPage,
}

/**
 * One narrow rail owns identity, navigation and the two things that must be reachable from every
 * page: the overlay switch and Start/Stop. The content column owns everything else, including its
 * own title, so nothing is stated twice.
 */
export function AppShell() {
  const { i18n, page, setPage, snapshot, commit, setOverlayVisible, run, busy } = useStore()
  const { t } = i18n
  const { ready } = setupState(snapshot)
  const Page = PAGES[page]
  const running = snapshot.running
  const startBusy = busy.has("toggle")
  const cfg = snapshot.settings.overlay as OverlayConfig

  return (
    <div className="flex h-full overflow-hidden">
      <aside className="flex w-[13.5rem] shrink-0 flex-col border-r border-sidebar-border bg-sidebar">
        <div className="flex items-center gap-2.5 px-4 pt-5 pb-7">
          <img src={appIcon} alt="" aria-hidden className="size-7 shrink-0" />
          <div className="min-w-0">
            <div className="truncate text-[13.5px] leading-none font-semibold tracking-[-0.02em]">OverlaySubs</div>
            <div className="mt-1.5 truncate text-[12px] leading-none font-medium text-muted-foreground">
              {t("brand_tagline")}
            </div>
          </div>
        </div>

        {/* A vertical rail is a list of destinations, so it shows one state per row: where you are
            and whether that page still needs attention. */}
        <nav aria-label={t("nav_label")} className="flex flex-col gap-0.5 px-2">
          {NAV.map(({ page: p, icon: Icon, key }) => {
            const active = p === page
            const needsSetup = p === "models" && !ready
            return (
              <button
                key={p}
                type="button"
                aria-current={active ? "page" : undefined}
                onClick={() => setPage(p)}
                className={cn(
                  "relative flex h-9 items-center gap-2.5 rounded-md px-3 text-[13px] whitespace-nowrap transition-colors",
                  "outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50",
                  active
                    ? "bg-sidebar-accent font-medium text-primary"
                    : "text-sidebar-foreground hover:bg-sidebar-accent",
                  active &&
                    "before:absolute before:inset-y-2 before:left-0 before:w-0.5 before:rounded-full before:bg-primary",
                )}
              >
                <Icon className="size-4 shrink-0" strokeWidth={active ? 2.1 : 1.9} />
                <span className="min-w-0 truncate">{t(key)}</span>
                {needsSetup && (
                  <CircleAlert className="ml-auto size-3.5 shrink-0 text-warning" aria-label={t("need_setup")} />
                )}
              </button>
            )
          })}
        </nav>

        <div className="mt-auto flex flex-col gap-4 px-3 pt-8 pb-4">
          {/* Both quick toggles act on the overlay window itself, so they live together; each
              carries its icon because the hairline group would otherwise read as one switch. */}
          <div className="divide-y divide-border/60 rounded-md border border-border/70 bg-card">
            <label className="flex cursor-pointer items-center gap-2.5 px-2.5 py-2 text-[12.5px] text-foreground/90">
              <MonitorPlay className="size-3.5 shrink-0 text-muted-foreground" />
              <span className="min-w-0 flex-1 truncate">{t("overlay_toggle")}</span>
              <Switch
                checked={snapshot.overlay_visible}
                onCheckedChange={(v) => void setOverlayVisible(v)}
                aria-label={t("overlay_toggle")}
              />
            </label>
            <label className="flex cursor-pointer items-center gap-2.5 px-2.5 py-2 text-[12.5px] text-foreground/90">
              <MousePointerClick className="size-3.5 shrink-0 text-muted-foreground" />
              <span className="min-w-0 flex-1 truncate">{t("click_through")}</span>
              <Switch
                checked={cfg.clickThrough}
                onCheckedChange={(v) =>
                  void commit((d) => {
                    ;(d.overlay as Record<string, unknown>).clickThrough = v
                  })
                }
                aria-label={t("click_through")}
              />
            </label>
          </div>

          <div>
            <Tooltip>
              {/* A disabled button gets no pointer events, so the span carries the hover. */}
              <TooltipTrigger asChild>
                <span className="block">
                  <Button
                    variant={running ? "destructive" : "default"}
                    disabled={!ready || startBusy}
                    aria-keyshortcuts={ariaHotkey(snapshot.settings.hotkey) || undefined}
                    className="h-9 w-full justify-center gap-2 px-4 text-[13px] font-semibold"
                    onClick={() => void run("toggle", () => invoke(running ? "stop" : "start"))}
                  >
                    {running ? <CircleStop className="size-4" /> : <Play className="size-4 fill-current" />}
                    {running ? t("stop") : t("start")}
                  </Button>
                </span>
              </TooltipTrigger>
              <TooltipContent side="right">
                {ready ? (
                  <span className="inline-flex items-center gap-1.5">
                    {t("hotkey")}
                    <Kbd>{prettyHotkey(snapshot.settings.hotkey)}</Kbd>
                  </span>
                ) : (
                  t("need_setup")
                )}
              </TooltipContent>
            </Tooltip>

            <div className="mt-2.5 flex items-center justify-between gap-2 text-[12px] text-muted-foreground">
              {running ? (
                <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
                  <span className="relative flex size-1.5">
                    <span className="absolute inline-flex size-full animate-ping rounded-full bg-live opacity-70" />
                    <span className="relative inline-flex size-1.5 rounded-full bg-live" />
                  </span>
                  {t("live")}
                </span>
              ) : (
                <span className="inline-flex shrink-0 items-center gap-1.5">
                  <Kbd>{prettyHotkey(snapshot.settings.hotkey)}</Kbd>
                </span>
              )}
              <div className="flex min-w-0 items-stretch gap-1">
                <ThemeMenu />
                {/* The globe marks the switch even for someone who cannot read the current language. */}
                <div className="relative min-w-0">
                  <Globe className="pointer-events-none absolute top-1/2 left-2 size-3.5 -translate-y-1/2" aria-hidden />
                  <select
                    aria-label={t("ui_lang")}
                    value={snapshot.settings.ui_lang}
                    onChange={(e) => void commit((d) => (d.ui_lang = e.target.value))}
                    className="w-full min-w-0 cursor-pointer appearance-none truncate rounded-md border border-border/70 bg-card py-1 pr-6 pl-7 text-foreground/85 outline-none hover:bg-accent/50 focus-visible:ring-[3px] focus-visible:ring-ring/50"
                  >
                    {UI_LANGS.map((l) => (
                      <option key={l.value} value={l.value}>
                        {l.label}
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="pointer-events-none absolute top-1/2 right-1.5 size-3.5 -translate-y-1/2" aria-hidden />
                </div>
              </div>
            </div>
          </div>
        </div>
      </aside>

      <main className="flex min-h-0 min-w-0 flex-1 flex-col">
        <UpdateBanner />
        <div className="page-scroll min-h-0 flex-1 overflow-y-auto">
          <div className="mx-auto w-full max-w-[56rem] px-9 pt-8 pb-20">
            <SetupNotice />
            <Page />
          </div>
        </div>
      </main>
    </div>
  )
}

function ThemeMenu() {
  const { i18n, snapshot, commit } = useStore()
  const { t } = i18n
  const current = THEMES.find((th) => th.value === snapshot.settings.theme) ?? THEMES[0]
  const Icon = current.icon
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={`${t("theme")}: ${t(current.key)}`}
        className="inline-flex shrink-0 cursor-pointer items-center rounded-md border border-border/70 bg-card px-1.5 text-foreground/85 outline-none hover:bg-accent/50 focus-visible:ring-[3px] focus-visible:ring-ring/50"
      >
        <Icon className="size-3.5" aria-hidden />
      </DropdownMenuTrigger>
      <DropdownMenuContent side="top" align="start">
        <DropdownMenuRadioGroup
          value={current.key}
          onValueChange={(key) => {
            const value = THEMES.find((th) => th.key === key)?.value ?? null
            void commit((d) => (d.theme = value))
          }}
        >
          {THEMES.map(({ key, icon: ItemIcon }) => (
            <DropdownMenuRadioItem key={key} value={key}>
              <ItemIcon className="text-muted-foreground" aria-hidden />
              {t(key)}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
