import * as React from "react"
import {
  Activity,
  AudioLines,
  Check,
  ChevronDown,
  CircleAlert,
  Cloud,
  Cpu,
  Download,
  Eye,
  EyeOff,
  FolderOpen,
  Gauge,
  HardDrive,
  Languages,
  ListRestart,
  RefreshCw,
  Save,
  ShieldCheck,
  Trash2,
  Zap,
} from "lucide-react"
import { open as openDialog } from "@tauri-apps/plugin-dialog"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Collapsible, CollapsibleContent } from "@/components/ui/collapsible"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Input } from "@/components/ui/input"
import { Progress } from "@/components/ui/progress"
import { Spinner } from "@/components/ui/spinner"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { PageHeader } from "@/components/page-header"
import { InlineSelect, Segmented } from "@/components/controls"
import { useStore } from "@/app/store"
import { invoke } from "@/lib/bridge"
import { fill } from "@/lib/format"
import { formatBytes, modelById, setupState } from "@/lib/setup"
import { cn } from "@/lib/utils"
import type { Backend, ModelDef } from "@/lib/types"

type ServiceKind = "asr" | "translator"

const DEFAULT_BASE_URL = "https://api.openai.com/v1"

function shortHost(url: string): string {
  try {
    return new URL(url).host
  } catch {
    return url
  }
}

function compactPath(path: string): string {
  const parts = path.split(/[\\/]/).filter(Boolean)
  if (parts.length <= 3) return path
  const sep = path.includes("\\") ? "\\" : "/"
  return `${parts[0]}${sep}…${sep}${parts.slice(-2).join(sep)}`
}

export function ModelsPage() {
  const { i18n, snapshot, commit, run, busy, refresh, toast, bench, setBench } = useStore()
  const { t } = i18n
  const s = snapshot.settings
  const { selected, missing, ready } = setupState(snapshot)
  const hw = snapshot.hardware
  const totalMissing = missing.reduce((sum, id) => sum + (modelById(snapshot, id)?.size ?? 0), 0)
  const downloading = busy.has("download")

  const asrCloud = s.asr_backend === "cloud"
  const translatorCloud = s.translator_backend === "cloud"
  const anyCloud = asrCloud || translatorCloud

  // Progressive disclosure: keep configured/healthy rows compact; expand only what the user
  // opens or switches to an unconfigured cloud service.
  const [openRows, setOpenRows] = React.useState<Record<"asr" | "translator" | "vad", boolean>>({
    asr: false,
    translator: false,
    vad: false,
  })
  const [hwOpen, setHwOpen] = React.useState(false)
  const [dirOpen, setDirOpen] = React.useState(false)

  const toggleRow = (key: "asr" | "translator" | "vad") =>
    setOpenRows((prev) => ({ ...prev, [key]: !prev[key] }))

  const setBackend = (kind: ServiceKind, next: Backend) => {
    void commit((d) => {
      if (kind === "asr") d.asr_backend = next
      else d.translator_backend = next
    })
    const configured = kind === "asr" ? snapshot.asr_api_configured : snapshot.translator_api_configured
    if (next === "cloud" && !configured) {
      setOpenRows((prev) => ({ ...prev, [kind]: true }))
    }
  }

  const detect = () =>
    void run("detect", async () => {
      const d = await invoke("detect")
      await commit((draft) => {
        draft.tier = d.tier
        draft.selection = d.selection
      })
      toast(`${t("detected")}: ${t("tier")} ${t(`tier_${d.tier}`)}`)
    })

  const download = () =>
    void run("download", async () => {
      await invoke("download", { ids: missing })
      await refresh()
      toast(t("download_done"))
    })

  const measure = () =>
    void run("bench", async () => {
      const b = await invoke("benchmark")
      setBench(b)
      if (b.downgraded_to) {
        await commit((draft) => {
          draft.tier = b.downgraded_to!.tier
          draft.selection = b.downgraded_to!.selection
        })
      }
      toast(t("bench_done"))
    })

  const hardwareSummary = React.useMemo(() => {
    const info = hw?.hardware
    if (!info) return t("not_ready")
    const gpu = info.gpu ? `${info.gpu.name} · ${(info.gpu.vram_mb / 1024).toFixed(0)} GB` : t("hardware_gpu_none")
    const parts = [gpu, s.tier ? t(`tier_${s.tier}`) : null, bench ? `RTF ${bench.rtf.toFixed(2)}` : null]
    return parts.filter(Boolean).join(" · ")
  }, [hw, s.tier, bench, t])

  const privacyNote = anyCloud
    ? asrCloud && translatorCloud
      ? t("cloud_privacy_both")
      : asrCloud
        ? t("cloud_privacy_asr")
        : t("cloud_privacy_translation")
    : null

  return (
    <div className="space-y-6">
      <PageHeader
        className="mb-2"
        title={t("models")}
        description={t("models_subtitle")}
        badge={
          <Badge
            variant="outline"
            className={cn(
              "gap-1.5 font-normal",
              ready ? "border-success/30 bg-success/8 text-success" : "border-warning/35 bg-warning/8 text-warning",
            )}
          >
            {ready ? <Check className="size-3.5" strokeWidth={2.5} /> : <CircleAlert className="size-3.5" />}
            {t(ready ? "ready" : "not_ready")}
          </Badge>
        }
      />

      {/* First-run guide appears only before hardware detection picks default local models. */}
      {!selected && (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-primary/25 bg-primary/5 px-5 py-4">
          <div className="min-w-0 flex-1 space-y-1">
            <p className="text-[14px] font-semibold tracking-[-0.01em] text-foreground">{t("first_run_title")}</p>
            <p className="max-w-[56ch] text-[12.5px] leading-relaxed text-muted-foreground">{t("first_run_desc")}</p>
          </div>
          <Button size="sm" disabled={busy.has("detect")} onClick={detect}>
            {busy.has("detect") ? <Spinner /> : <Gauge className="size-3.5" />}
            {t("detect")}
          </Button>
        </div>
      )}

      {/* Single unified pipeline card: ASR -> Translation -> VAD */}
      <section aria-label={t("processing_services")}>
        <div className="overflow-hidden rounded-xl border border-border/80 bg-card shadow-[0_1px_2px_rgb(0_0_0/0.03)]">
          <div className="divide-y divide-border/60">
            <PipelineServiceRow
              kind="asr"
              icon={AudioLines}
              title={t("asr")}
              backend={asrCloud ? "cloud" : "local"}
              onBackendChange={(next) => setBackend("asr", next)}
              expanded={openRows.asr}
              onToggleExpand={() => toggleRow("asr")}
              deviceKey="asr_device"
            />
            <PipelineServiceRow
              kind="translator"
              icon={Languages}
              title={t("translator")}
              backend={translatorCloud ? "cloud" : "local"}
              onBackendChange={(next) => setBackend("translator", next)}
              expanded={openRows.translator}
              onToggleExpand={() => toggleRow("translator")}
              deviceKey="translator_device"
            />
            <VadRow expanded={openRows.vad} onToggleExpand={() => toggleRow("vad")} />
          </div>

          {/* Action footer appears only when local models need downloading or a restart note matters. */}
          {(missing.length > 0 && selected) || snapshot.running ? (
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border/60 bg-muted/25 px-5 py-3.5 dark:bg-background/45">
              {missing.length > 0 && selected ? (
                <>
                  <div className="flex min-w-0 items-center gap-2 text-[12.5px] text-muted-foreground">
                    <Download className="size-3.5 shrink-0 text-primary" />
                    <span className="truncate">
                      {fill(t("download_needed_summary"), { n: missing.length })}
                      {" · "}
                      <span className="font-mono tabular-nums text-foreground">{formatBytes(totalMissing)}</span>
                    </span>
                  </div>
                  <Button size="sm" disabled={downloading} onClick={download}>
                    {downloading ? <Spinner /> : <Download className="size-3.5" />}
                    {downloading ? t("downloading") : `${t("download_selected")} · ${formatBytes(totalMissing)}`}
                  </Button>
                </>
              ) : (
                <p className="text-[12px] text-muted-foreground">
                  {anyCloud ? t("cloud_restart_note") : t("model_restart_note")}
                </p>
              )}
            </div>
          ) : null}
        </div>

        {/* Calm privacy footnote only when audio or text leaves this computer. */}
        {privacyNote && (
          <p className="mt-2.5 flex items-start gap-2 px-1 text-[12px] leading-relaxed text-muted-foreground">
            <ShieldCheck className="mt-0.5 size-3.5 shrink-0 text-warning" />
            <span>{privacyNote}</span>
          </p>
        )}
      </section>

      {/* Secondary environment controls tucked into one quiet hairline group. */}
      <section aria-label={t("advanced")}>
        <div className="overflow-hidden rounded-xl border border-border/80 bg-card shadow-[0_1px_2px_rgb(0_0_0/0.03)] divide-y divide-border/60">
          <Collapsible open={hwOpen} onOpenChange={setHwOpen}>
            <button
              type="button"
              onClick={() => setHwOpen((v) => !v)}
              aria-expanded={hwOpen}
              className="group flex w-full items-center justify-between gap-4 px-5 py-3.5 text-left transition-colors outline-none hover:bg-accent/35 focus-visible:bg-accent/35 focus-visible:ring-[3px] focus-visible:ring-inset focus-visible:ring-ring/40"
            >
              <span className="flex min-w-0 items-center gap-3">
                <Cpu className="size-4 shrink-0 text-muted-foreground" />
                <span className="text-[13.5px] font-medium whitespace-nowrap">{t("system_and_speed")}</span>
                <span className="min-w-0 truncate text-[12px] text-muted-foreground tabular-nums">
                  {hardwareSummary}
                </span>
              </span>
              <ChevronDown
                className={cn(
                  "size-4 shrink-0 text-muted-foreground transition-transform duration-200",
                  hwOpen && "rotate-180",
                )}
              />
            </button>
            <CollapsibleContent>
              <div className="border-t border-border/60 bg-muted/20 px-5 py-4 space-y-4 dark:bg-background/45">
                <HardwareDetails />
                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border/60 pt-3.5">
                  <div className="min-w-0 text-[12px] text-muted-foreground">
                    {anyCloud ? (
                      <span>{t("benchmark_cloud_note")}</span>
                    ) : bench ? (
                      <span className="inline-flex flex-wrap items-center gap-2">
                        <span>{t("rtf")}:</span>
                        <span
                          className={cn(
                            "font-mono text-[12.5px] font-semibold tabular-nums",
                            bench.rtf < 1 ? "text-success" : "text-destructive",
                          )}
                        >
                          {bench.rtf.toFixed(2)}
                        </span>
                        <span className="text-muted-foreground/80">· {t("bench_rtf_hint")}</span>
                        {bench.downgraded_to && (
                          <Badge variant="secondary" className="font-normal">
                            {t("downgrade")}: {t(`tier_${bench.downgraded_to.tier}`)}
                          </Badge>
                        )}
                      </span>
                    ) : (
                      <span>{t("step_bench_desc")}</span>
                    )}
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <Button size="sm" variant="outline" disabled={busy.has("detect")} onClick={detect}>
                      {busy.has("detect") ? <Spinner /> : <RefreshCw className="size-3.5" />}
                      {selected ? t("redetect") : t("detect")}
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={!ready || busy.has("bench") || anyCloud}
                      onClick={measure}
                    >
                      {busy.has("bench") ? <Spinner /> : <Zap className="size-3.5" />}
                      {busy.has("bench") ? t("benchmarking") : t("benchmark")}
                    </Button>
                  </div>
                </div>
              </div>
            </CollapsibleContent>
          </Collapsible>

          <Collapsible open={dirOpen} onOpenChange={setDirOpen}>
            <button
              type="button"
              onClick={() => setDirOpen((v) => !v)}
              aria-expanded={dirOpen}
              className="group flex w-full items-center justify-between gap-4 px-5 py-3.5 text-left transition-colors outline-none hover:bg-accent/35 focus-visible:bg-accent/35 focus-visible:ring-[3px] focus-visible:ring-inset focus-visible:ring-ring/40"
            >
              <span className="flex min-w-0 items-center gap-3">
                <FolderOpen className="size-4 shrink-0 text-muted-foreground" />
                <span className="text-[13.5px] font-medium whitespace-nowrap">{t("models_dir")}</span>
                <span className="min-w-0 truncate font-mono text-[12px] text-muted-foreground/85">
                  {compactPath(snapshot.models_dir)}
                </span>
              </span>
              <ChevronDown
                className={cn(
                  "size-4 shrink-0 text-muted-foreground transition-transform duration-200",
                  dirOpen && "rotate-180",
                )}
              />
            </button>
            <CollapsibleContent>
              <div className="flex flex-wrap items-center justify-between gap-4 border-t border-border/60 bg-muted/20 px-5 py-4 dark:bg-background/45">
                <div className="min-w-0 flex-1 space-y-1">
                  <p className="text-[12px] text-muted-foreground">{t("models_dir_hint")}</p>
                  <p className="break-all font-mono text-[12px] text-foreground/90">{snapshot.models_dir}</p>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={busy.has("dir")}
                  onClick={() =>
                    void run("dir", async () => {
                      const dir = await openDialog({ directory: true })
                      if (!dir) return
                      if (!(await commit((d) => (d.models_dir = dir as string)))) return
                      await refresh()
                      toast(t("saved"))
                    })
                  }
                >
                  <FolderOpen className="size-3.5" />
                  {t("change")}
                </Button>
              </div>
            </CollapsibleContent>
          </Collapsible>
        </div>
      </section>
    </div>
  )
}

function PipelineServiceRow({
  kind,
  icon: Icon,
  title,
  backend,
  onBackendChange,
  expanded,
  onToggleExpand,
  deviceKey,
}: {
  kind: ServiceKind
  icon: React.ElementType
  title: string
  backend: Backend
  onBackendChange: (next: Backend) => void
  expanded: boolean
  onToggleExpand: () => void
  deviceKey: "asr_device" | "translator_device"
}) {
  const { i18n, snapshot, progress } = useStore()
  const { t } = i18n
  const s = snapshot.settings
  const sel = s.selection
  const current = sel ? modelById(snapshot, sel[kind]) : undefined
  const have = current ? snapshot.downloaded.includes(current.id) : false
  const p = current ? progress[current.id] : undefined

  const baseUrl =
    kind === "asr"
      ? (s.asr_api_base_url ?? DEFAULT_BASE_URL)
      : (s.translator_api_base_url ?? DEFAULT_BASE_URL)
  const cloudModel =
    kind === "asr" ? (s.asr_api_model ?? "whisper-1") : (s.translator_api_model ?? "gpt-4o-mini")
  const apiConfigured = kind === "asr" ? !!snapshot.asr_api_configured : !!snapshot.translator_api_configured

  const isCloud = backend === "cloud"
  const isReady = isCloud ? apiConfigured : have

  const subtitle = isCloud
    ? apiConfigured
      ? `${cloudModel} · ${shortHost(baseUrl)}`
      : t("cloud_key_placeholder")
    : current
      ? `${current.label} · ${formatBytes(current.size)}`
      : t("step_locked")

  return (
    <Collapsible open={expanded} onOpenChange={() => onToggleExpand()}>
      <div className={cn("transition-colors", expanded && "bg-muted/15")}>
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3 px-5 py-4">
          {/* Identity & concise live summary */}
          <button
            type="button"
            onClick={onToggleExpand}
            aria-expanded={expanded}
            className="group flex min-w-[14rem] flex-1 items-center gap-3.5 rounded-md text-left outline-none focus-visible:ring-[3px] focus-visible:ring-ring/40"
          >
            <span
              className={cn(
                "grid size-9 shrink-0 place-items-center rounded-lg border transition-colors",
                isReady
                  ? "border-border/70 bg-muted/60 text-foreground"
                  : "border-warning/30 bg-warning/10 text-warning",
              )}
            >
              <Icon className="size-4" strokeWidth={2} />
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[14px] font-semibold tracking-[-0.01em] text-foreground">{title}</span>
                {p && !isCloud ? (
                  <span className="inline-flex items-center gap-1.5 font-mono text-[11.5px] tabular-nums text-primary">
                    {Math.floor((100 * p.done) / p.total)}%
                  </span>
                ) : (
                  <StatusPill ready={isReady} label={isCloud ? (apiConfigured ? t("cloud_status_configured") : t("cloud_status_needs_setup")) : current ? (have ? t("model_ready") : t("model_missing")) : t("not_ready")} />
                )}
              </div>
              <p className="mt-0.5 truncate text-[12.5px] text-muted-foreground tabular-nums">{subtitle}</p>
              {p && !isCloud && (
                <div className="mt-2 max-w-[16rem]">
                  <Progress value={Math.floor((100 * p.done) / p.total)} className="h-1.5" />
                </div>
              )}
            </div>
          </button>

          {/* Primary mode switch + progressive disclosure trigger */}
          <div className="flex shrink-0 items-center gap-2.5">
            <Segmented<Backend>
              ariaLabel={title}
              value={backend}
              onChange={onBackendChange}
              options={[
                { value: "local", label: t("backend_local") },
                { value: "cloud", label: t("backend_cloud") },
              ]}
            />
            <Button
              size="sm"
              variant={expanded ? "secondary" : "ghost"}
              onClick={onToggleExpand}
              aria-expanded={expanded}
              className="gap-1 px-2.5 text-[12.5px] text-muted-foreground hover:text-foreground"
            >
              <span>{expanded ? t("pipeline_collapse") : t("pipeline_configure")}</span>
              <ChevronDown
                className={cn("size-3.5 transition-transform duration-200", expanded && "rotate-180")}
              />
            </Button>
          </div>
        </div>

        <CollapsibleContent>
          <div className="border-t border-border/60 bg-muted/25 px-5 py-4 dark:bg-background/45">
            {isCloud ? (
              <CloudConfigPanel kind={kind} />
            ) : (
              <LocalModelPanel kind={kind} current={current} deviceKey={deviceKey} />
            )}
          </div>
        </CollapsibleContent>
      </div>
    </Collapsible>
  )
}

function VadRow({ expanded, onToggleExpand }: { expanded: boolean; onToggleExpand: () => void }) {
  const { i18n, snapshot, progress, run, refresh, toast } = useStore()
  const { t } = i18n
  const [confirmDelete, setConfirmDelete] = React.useState(false)
  const sel = snapshot.settings.selection
  const current = sel ? modelById(snapshot, sel.vad) : undefined
  const have = current ? snapshot.downloaded.includes(current.id) : false
  const p = current ? progress[current.id] : undefined

  return (
    <Collapsible open={expanded} onOpenChange={() => onToggleExpand()}>
      <div className={cn("transition-colors", expanded && "bg-muted/15")}>
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2.5 px-5 py-3.5">
          <button
            type="button"
            onClick={onToggleExpand}
            aria-expanded={expanded}
            className="flex min-w-[14rem] flex-1 items-center gap-3.5 rounded-md text-left outline-none focus-visible:ring-[3px] focus-visible:ring-ring/40"
          >
            <span
              className={cn(
                "grid size-9 shrink-0 place-items-center rounded-lg border",
                have
                  ? "border-border/70 bg-muted/60 text-muted-foreground"
                  : "border-warning/30 bg-warning/10 text-warning",
              )}
            >
              <Activity className="size-4" strokeWidth={2} />
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[14px] font-semibold tracking-[-0.01em] text-foreground">{t("vad")}</span>
                <StatusPill
                  ready={have}
                  label={current ? (have ? t("model_ready") : t("model_missing")) : t("not_ready")}
                />
              </div>
              <p className="mt-0.5 truncate text-[12.5px] text-muted-foreground tabular-nums">
                {current ? `${current.label} · ${formatBytes(current.size)}` : t("step_locked")}
              </p>
              {p && (
                <div className="mt-2 max-w-[16rem]">
                  <Progress value={Math.floor((100 * p.done) / p.total)} className="h-1.5" />
                </div>
              )}
            </div>
          </button>

          <div className="flex shrink-0 items-center gap-2.5">
            <Badge variant="outline" className="gap-1 font-normal text-muted-foreground">
              <HardDrive className="size-3" />
              {t("vad_local_only")} · CPU
            </Badge>
            <Button
              size="icon-sm"
              variant={expanded ? "secondary" : "ghost"}
              aria-label={t("details")}
              aria-expanded={expanded}
              onClick={onToggleExpand}
              className="text-muted-foreground hover:text-foreground"
            >
              <ChevronDown
                className={cn("size-3.5 transition-transform duration-200", expanded && "rotate-180")}
              />
            </Button>
          </div>
        </div>

        <CollapsibleContent>
          <div className="flex flex-wrap items-center justify-between gap-4 border-t border-border/60 bg-muted/25 px-5 py-3.5 dark:bg-background/45">
            <p className="max-w-[54ch] text-[12.5px] leading-relaxed text-muted-foreground">{t("vad_hint")}</p>
            {current && have && (
              <Button
                size="sm"
                variant="outline"
                className="text-muted-foreground hover:border-destructive/40 hover:bg-destructive/5 hover:text-destructive"
                onClick={() => setConfirmDelete(true)}
              >
                <Trash2 className="size-3.5" />
                {t("delete")}
              </Button>
            )}
          </div>
        </CollapsibleContent>
      </div>

      {current && (
        <AlertDialog open={confirmDelete} onOpenChange={setConfirmDelete}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>{t("delete_title")}</AlertDialogTitle>
              <AlertDialogDescription>{fill(t("delete_desc"), { name: current.label })}</AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>{t("cancel")}</AlertDialogCancel>
              <AlertDialogAction
                variant="destructive"
                onClick={() =>
                  void run(`delete:${current.id}`, async () => {
                    await invoke("delete_model", { id: current.id })
                    await refresh()
                    toast(t("deleted"))
                  })
                }
              >
                {t("confirm_delete")}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      )}
    </Collapsible>
  )
}

function StatusPill({ ready, label }: { ready: boolean; label: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11.5px] leading-none font-medium",
        ready
          ? "bg-success/12 text-success dark:bg-success/18 dark:brightness-125"
          : "bg-warning/12 text-warning dark:bg-warning/18 dark:brightness-125",
      )}
    >
      {ready ? <Check className="size-3" strokeWidth={2.75} /> : <span className="size-1.5 rounded-full bg-current" />}
      {label}
    </span>
  )
}

function LocalModelPanel({
  kind,
  current,
  deviceKey,
}: {
  kind: ServiceKind
  current: ModelDef | undefined
  deviceKey: "asr_device" | "translator_device"
}) {
  const { i18n, snapshot, commit, run, toast, refresh, busy } = useStore()
  const { t } = i18n
  const [confirmDelete, setConfirmDelete] = React.useState(false)

  if (!current) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-[12.5px] text-muted-foreground">{t("step_locked")}</p>
      </div>
    )
  }

  const models = snapshot.registry.models.filter((m) => m.kind === kind)
  const have = snapshot.downloaded.includes(current.id)
  const deviceOptions = [
    { value: "auto", label: t("run_auto") },
    ...(snapshot.gpu_build ? [{ value: "gpu", label: t("run_gpu") }] : []),
    { value: "cpu", label: t("run_cpu") },
  ]

  return (
    <>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-end">
        <div className="space-y-1.5">
          <span className="block text-[12px] font-medium text-muted-foreground">{t("model")}</span>
          <InlineSelect
            ariaLabel={t(kind)}
            value={current.id}
            onChange={(id) => void commit((d) => (d.selection![kind] = id))}
            options={models.map((m) => ({
              value: m.id,
              label: `${m.label} · ${formatBytes(m.size)}${snapshot.downloaded.includes(m.id) ? " ✓" : ""}`,
            }))}
            className="h-9 w-full max-w-none bg-card"
          />
        </div>

        <div className="flex flex-wrap items-end gap-2">
          <div className="space-y-1.5">
            <span className="block text-[12px] font-medium text-muted-foreground">{t("run_on")}</span>
            <InlineSelect
              ariaLabel={t("run_on")}
              value={snapshot.settings[deviceKey]}
              onChange={(v) => void commit((d) => (d[deviceKey] = v as typeof d.asr_device))}
              options={deviceOptions}
              className="h-9 min-w-[6.75rem] bg-card"
            />
          </div>
          {have ? (
            <Button
              size="sm"
              variant="outline"
              className="h-9 text-muted-foreground hover:border-destructive/40 hover:bg-destructive/5 hover:text-destructive"
              onClick={() => setConfirmDelete(true)}
            >
              <Trash2 className="size-3.5" />
              {t("delete")}
            </Button>
          ) : (
            <Button
              size="sm"
              variant="outline"
              className="h-9 bg-card dark:bg-card dark:hover:bg-accent/70"
              disabled={busy.has("download")}
              onClick={() =>
                void run("download", async () => {
                  await invoke("download", { ids: [current.id] })
                  await refresh()
                  toast(t("download_done"))
                })
              }
            >
              {busy.has("download") ? <Spinner /> : <Download className="size-3.5" />}
              {t("download")}
            </Button>
          )}
        </div>
      </div>

      {!snapshot.gpu_build && (
        <p className="mt-3 text-[12px] text-muted-foreground">{t("gpu_build_cpu")}</p>
      )}

      <AlertDialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("delete_title")}</AlertDialogTitle>
            <AlertDialogDescription>{fill(t("delete_desc"), { name: current.label })}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("cancel")}</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() =>
                void run(`delete:${current.id}`, async () => {
                  await invoke("delete_model", { id: current.id })
                  await refresh()
                  toast(t("deleted"))
                })
              }
            >
              {t("confirm_delete")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}

function CloudConfigPanel({ kind }: { kind: ServiceKind }) {
  const { i18n, snapshot, commit, run, toast, refresh, busy } = useStore()
  const { t, errText } = i18n
  const s = snapshot.settings
  const savedBaseUrl =
    kind === "asr" ? (s.asr_api_base_url ?? DEFAULT_BASE_URL) : (s.translator_api_base_url ?? DEFAULT_BASE_URL)
  const savedModel =
    kind === "asr" ? (s.asr_api_model ?? "whisper-1") : (s.translator_api_model ?? "gpt-4o-mini")
  const configured = kind === "asr" ? !!snapshot.asr_api_configured : !!snapshot.translator_api_configured

  const [baseDraft, setBaseDraft] = React.useState(savedBaseUrl)
  const [modelDraft, setModelDraft] = React.useState(savedModel)
  const [key, setKey] = React.useState("")
  const [showKey, setShowKey] = React.useState(false)
  const [models, setModels] = React.useState<string[]>([])
  const [status, setStatus] = React.useState<{ tone: "ok" | "error"; text: string } | null>(null)

  React.useEffect(() => {
    setBaseDraft(savedBaseUrl)
    setModelDraft(savedModel)
  }, [savedBaseUrl, savedModel])

  const dirty =
    baseDraft.trim() !== savedBaseUrl.trim() ||
    modelDraft.trim() !== savedModel.trim() ||
    key.trim().length > 0

  const saving = busy.has(`cloud-save:${kind}`)
  const testing = busy.has(`cloud-test:${kind}`)
  const loadingModels = busy.has(`cloud-models:${kind}`)
  const removingKey = busy.has(`key-remove:${kind}`)
  const canSubmit = configured || key.trim().length > 0

  const saveConfig = () => {
    setStatus(null)
    void run(`cloud-save:${kind}`, async () => {
      if (!baseDraft.trim() || !modelDraft.trim()) {
        setStatus({ tone: "error", text: errText("E_CLOUD_CONFIG|") })
        throw "E_CLOUD_CONFIG|"
      }
      let storedKey = false
      try {
        if (key.trim()) {
          await invoke("store_cloud_api_key", { kind, apiKey: key.trim() })
          storedKey = true
        }
      } catch (e) {
        setStatus({ tone: "error", text: errText(e) })
        throw e
      }
      if (
        !(await commit((d) => {
          if (kind === "asr") {
            d.asr_api_base_url = baseDraft.trim()
            d.asr_api_model = modelDraft.trim()
          } else {
            d.translator_api_base_url = baseDraft.trim()
            d.translator_api_model = modelDraft.trim()
          }
        }))
      ) {
        if (storedKey) await refresh()
        return
      }
      await refresh()
      setStatus({ tone: "ok", text: t("cloud_config_saved") })
      toast(t("cloud_config_saved"))
    })
  }

  const testConfig = () => {
    setStatus(null)
    void run(`cloud-test:${kind}`, async () => {
      try {
        await invoke("cloud_api_test", {
          kind,
          baseUrl: baseDraft.trim(),
          model: modelDraft.trim(),
          apiKey: key.trim() || null,
        })
        setStatus({ tone: "ok", text: t("cloud_test_ok") })
        toast(t("cloud_test_ok"))
      } catch (e) {
        setStatus({ tone: "error", text: errText(e) })
        throw e
      }
    })
  }

  const removeKey = () => {
    setStatus(null)
    void run(`key-remove:${kind}`, async () => {
      await invoke("store_cloud_api_key", { kind, apiKey: null })
      setKey("")
      await refresh()
      toast(t("cloud_key_removed"))
    })
  }

  const fetchModels = () => {
    setStatus(null)
    void run(`cloud-models:${kind}`, async () => {
      try {
        const list = await invoke("cloud_api_models", {
          kind,
          baseUrl: baseDraft.trim(),
          apiKey: key.trim() || null,
        })
        setModels(list)
        setStatus({ tone: "ok", text: fill(t("cloud_model_count"), { n: list.length }) })
        toast(t("cloud_models_loaded"))
      } catch (e) {
        setStatus({ tone: "error", text: errText(e) })
        throw e
      }
    })
  }

  return (
    <div className="space-y-4">
      <p className="flex items-start gap-2 text-[12px] leading-relaxed text-muted-foreground">
        <Cloud className="mt-0.5 size-3.5 shrink-0" />
        <span>{t("cloud_compat_note")}</span>
      </p>

      <div className="space-y-3.5">
        <label className="block space-y-1.5">
          <span className="text-[12px] font-medium text-foreground/85">{t("cloud_api_url")}</span>
          <Input
            className="h-9 bg-card font-mono text-[13px] dark:bg-card"
            value={baseDraft}
            onChange={(e) => {
              setBaseDraft(e.target.value)
              setModels([])
              setStatus(null)
            }}
            placeholder={DEFAULT_BASE_URL}
            spellCheck={false}
          />
        </label>

        <div className="grid gap-3.5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)]">
          <div className="space-y-1.5">
            <div className="flex min-h-[1.125rem] items-center justify-between gap-2">
              <label htmlFor={`cloud-key-${kind}`} className="text-[12px] font-medium text-foreground/85">
                {t("cloud_api_key")}
              </label>
              {configured && (
                <span className="inline-flex items-center gap-1 text-[11.5px] font-medium text-success dark:brightness-125">
                  <Check className="size-3" strokeWidth={2.75} />
                  {t("cloud_status_key_saved")}
                </span>
              )}
            </div>
            <div className="flex items-center gap-1.5">
              <div className="relative flex-1">
                <Input
                  id={`cloud-key-${kind}`}
                  type={showKey ? "text" : "password"}
                  className="h-9 bg-card pr-9 font-mono text-[13px] dark:bg-card"
                  value={key}
                  onChange={(e) => {
                    setKey(e.target.value)
                    setStatus(null)
                  }}
                  placeholder={configured ? t("cloud_replace_key_hint") : t("cloud_key_placeholder")}
                  autoComplete="off"
                  spellCheck={false}
                />
                <button
                  type="button"
                  onClick={() => setShowKey((v) => !v)}
                  aria-label={t(showKey ? "cloud_hide_key" : "cloud_show_key")}
                  className="absolute top-1/2 right-2 -translate-y-1/2 rounded p-1 text-muted-foreground transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none"
                >
                  {showKey ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />}
                </button>
              </div>
              {configured && (
                <Button
                  size="icon-sm"
                  variant="ghost"
                  className="h-9 w-9 shrink-0 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                  aria-label={t("cloud_remove_key")}
                  title={t("cloud_remove_key")}
                  disabled={removingKey}
                  onClick={removeKey}
                >
                  {removingKey ? <Spinner /> : <Trash2 className="size-3.5" />}
                </Button>
              )}
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex min-h-[1.125rem] items-center">
              <label htmlFor={`cloud-model-${kind}`} className="text-[12px] font-medium text-foreground/85">
                {t("cloud_model_id")}
              </label>
            </div>
            <div className="flex items-center gap-1.5">
              <Input
                id={`cloud-model-${kind}`}
                className="h-9 bg-card font-mono text-[13px] dark:bg-card"
                value={modelDraft}
                onChange={(e) => {
                  setModelDraft(e.target.value)
                  setStatus(null)
                }}
                placeholder={kind === "asr" ? "whisper-1" : "gpt-4o-mini"}
                spellCheck={false}
              />
              {models.length > 0 && (
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button
                      size="icon-sm"
                      variant="outline"
                      className="h-9 w-9 shrink-0 bg-card dark:bg-card dark:hover:bg-accent/70"
                      aria-label={t("cloud_pick_model")}
                      title={t("cloud_pick_model")}
                    >
                      <ChevronDown className="size-4" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="max-h-60 min-w-[14rem] overflow-y-auto">
                    {models.map((id) => (
                      <DropdownMenuItem
                        key={id}
                        className="font-mono text-[12.5px]"
                        onSelect={() => {
                          setModelDraft(id)
                          setStatus(null)
                        }}
                      >
                        {id}
                      </DropdownMenuItem>
                    ))}
                  </DropdownMenuContent>
                </DropdownMenu>
              )}
              <Button
                size="sm"
                variant="outline"
                className="h-9 shrink-0 bg-card dark:bg-card dark:hover:bg-accent/70"
                onClick={fetchModels}
                disabled={loadingModels || !canSubmit}
              >
                {loadingModels ? <Spinner /> : <ListRestart className="size-3.5" />}
                <span className="hidden sm:inline">{loadingModels ? t("loading") : t("cloud_get_models")}</span>
              </Button>
            </div>
          </div>
        </div>
      </div>

      {/* Inline status + action bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border/60 pt-3.5">
        <div className="min-w-0 flex-1 text-[12px]">
          {status ? (
            <span
              className={cn(
                "inline-flex items-start gap-1.5 font-medium",
                status.tone === "ok" ? "text-success dark:brightness-125" : "text-destructive",
              )}
            >
              {status.tone === "ok" ? (
                <Check className="mt-0.5 size-3.5 shrink-0" strokeWidth={2.5} />
              ) : (
                <CircleAlert className="mt-0.5 size-3.5 shrink-0" />
              )}
              <span className="min-w-0 break-words">{status.text}</span>
            </span>
          ) : dirty ? (
            <span className="inline-flex items-center gap-1.5 text-warning">
              <span className="size-1.5 rounded-full bg-warning" />
              {t("cloud_unsaved")}
            </span>
          ) : null}
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <Button
            size="sm"
            variant="outline"
            className="bg-card dark:bg-card dark:hover:bg-accent/70"
            onClick={testConfig}
            disabled={testing || saving || loadingModels || !baseDraft.trim() || !modelDraft.trim()}
          >
            {testing ? <Spinner /> : null}
            {t("cloud_test")}
          </Button>
          <Button
            size="sm"
            onClick={saveConfig}
            disabled={saving || testing || loadingModels || !canSubmit}
          >
            {saving ? <Spinner /> : <Save className="size-3.5" />}
            {t("cloud_save_config")}
          </Button>
        </div>
      </div>
    </div>
  )
}

function HardwareDetails() {
  const { i18n, snapshot } = useStore()
  const { t } = i18n
  const hw = snapshot.hardware?.hardware
  const s = snapshot.settings
  if (!hw) return <p className="text-[12.5px] text-muted-foreground">{t("step_detect_desc")}</p>

  const gpu = hw.gpu
    ? `${hw.gpu.name} · ${(hw.gpu.vram_mb / 1024).toFixed(1)} GB${hw.gpu.unified ? ` (${t("hardware_unified")})` : ""}`
    : t("hardware_gpu_none")

  return (
    <dl className="grid gap-x-6 gap-y-2.5 text-[12.5px] sm:grid-cols-2">
      <div className="min-w-0">
        <dt className="text-muted-foreground">CPU</dt>
        <dd className="mt-0.5 truncate font-medium text-foreground">
          {hw.cpu_name} ({hw.cpu_threads} threads)
        </dd>
      </div>
      <div className="min-w-0">
        <dt className="text-muted-foreground">GPU</dt>
        <dd className="mt-0.5 truncate font-medium text-foreground">{gpu}</dd>
      </div>
      <div className="min-w-0">
        <dt className="text-muted-foreground">RAM</dt>
        <dd className="mt-0.5 font-medium text-foreground tabular-nums">{(hw.ram_mb / 1024).toFixed(0)} GB</dd>
      </div>
      <div className="min-w-0">
        <dt className="text-muted-foreground">{t("tier")}</dt>
        <dd className="mt-0.5 flex items-center gap-2 font-medium text-foreground">
          <span>{s.tier ? t(`tier_${s.tier}`) : "—"}</span>
          {snapshot.hardware && (
            <span className="font-normal text-muted-foreground tabular-nums">
              · {t("last_checked")} {new Date(snapshot.hardware.detected_at * 1000).toLocaleDateString(s.ui_lang || "en")}
            </span>
          )}
        </dd>
      </div>
    </dl>
  )
}
