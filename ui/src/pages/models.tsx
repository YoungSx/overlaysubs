import * as React from "react"
import { Check, CircleAlert, Cpu, Download, FolderOpen, Gauge, Trash2, Zap } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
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
import { Disclosure, PageHeader, Section } from "@/components/page-header"
import { SettingRow, SettingsCard } from "@/components/settings-field"
import { InlineSelect } from "@/components/controls"
import { useStore } from "@/app/store"
import { invoke } from "@/lib/bridge"
import { formatBytes, modelById, setupState } from "@/lib/setup"
import { fill } from "@/lib/format"
import { cn } from "@/lib/utils"
import { open as openDialog } from "@tauri-apps/plugin-dialog"
import type { ModelKind } from "@/lib/types"

const ROWS: { kind: ModelKind; key: "asr" | "translator" | "vad"; labelKey: string; deviceKey?: "asr_device" | "translator_device" }[] = [
  { kind: "asr", key: "asr", labelKey: "asr", deviceKey: "asr_device" },
  { kind: "translator", key: "translator", labelKey: "translator", deviceKey: "translator_device" },
  { kind: "vad", key: "vad", labelKey: "vad" },
]

export function ModelsPage() {
  const { i18n, snapshot, commit, run, busy, refresh, toast, bench, setBench } = useStore()
  const { t } = i18n
  const s = snapshot.settings
  const { selected, missing, ready } = setupState(snapshot)
  const totalMissing = missing.reduce((sum, id) => sum + (modelById(snapshot, id)?.size ?? 0), 0)
  const hw = snapshot.hardware

  const stepState = (n: number) => (n === 1 ? (selected ? "done" : "current") : n === 2 ? (ready ? "done" : selected ? "current" : "locked") : ready ? "current" : "locked")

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
      const ids = missing
      await invoke("download", { ids })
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

  return (
    <>
      <PageHeader
        title={t("models")}
        description={t("models_intro")}
        badge={
          <Badge variant="outline" className={cn("gap-1.5 font-normal", ready ? "text-success" : "text-warning")}>
            {ready ? <Check className="size-3.5" strokeWidth={2.6} /> : <CircleAlert className="size-3.5" />}
            {t(ready ? "ready" : "not_ready")}
          </Badge>
        }
      />

      {/* The three steps run in order, so the rail is an ordered list and names the step the reader is on. */}
      <ol className="mb-8 flex items-center gap-2">
        <li aria-current={stepState(1) === "current" ? "step" : undefined}>
          <StepBadge n={1} state={stepState(1)} label={t("step_detect")} />
        </li>
        <li aria-hidden className="h-px flex-1 bg-border" />
        <li aria-current={stepState(2) === "current" ? "step" : undefined}>
          <StepBadge n={2} state={stepState(2)} label={t("step_download")} />
        </li>
        <li aria-hidden className="h-px flex-1 bg-border" />
        <li aria-current={stepState(3) === "current" ? "step" : undefined}>
          <StepBadge n={3} state={stepState(3)} label={t("step_bench")} />
        </li>
      </ol>

      <Section
        title={fill(t("step_n"), { n: 1 })}
        description={t("step_detect_desc")}
        actions={
          <Button size="sm" variant={selected ? "outline" : "default"} disabled={busy.has("detect")} onClick={detect}>
            {busy.has("detect") ? <Spinner /> : <Gauge className="size-3.5" />}
            {selected ? t("redetect") : t("detect")}
          </Button>
        }
      >
        <SettingsCard>
          <SettingRow label={t("hardware_title")}>
            <HardwareSummary />
          </SettingRow>
          {s.tier && (
            <SettingRow label={t("tier")}>
              <Badge variant="secondary" className="font-normal">
                {t(`tier_${s.tier}`)}
              </Badge>
            </SettingRow>
          )}
          {hw && (
            <SettingRow label={t("last_checked")}>
              <span className="text-[12.5px] text-muted-foreground">
                {new Date(hw.detected_at * 1000).toLocaleDateString(s.ui_lang || "en")}
              </span>
            </SettingRow>
          )}
        </SettingsCard>
      </Section>

      <Section
        title={fill(t("step_n"), { n: 2 })}
        description={selected ? t("step_download_desc") : t("step_locked")}
        actions={
          selected ? (
            <Button size="sm" disabled={ready || busy.has("download")} onClick={download}>
              {busy.has("download") ? <Spinner /> : <Download className="size-3.5" />}
              {ready ? t("models_ready") : `${t("download")} · ${formatBytes(totalMissing)}`}
            </Button>
          ) : undefined
        }
      >
        {selected ? (
          <SettingsCard>
            {ROWS.map((row) => (
              <ModelRow key={row.kind} kind={row.kind} selectionKey={row.key} label={t(row.labelKey)} deviceKey={row.deviceKey} />
            ))}
            {!snapshot.gpu_build && (
              <p className="border-t border-border/60 py-2.5 text-[12px] text-muted-foreground">{t("gpu_build_cpu")}</p>
            )}
            {snapshot.running && (
              <p className="border-t border-border/60 py-2.5 text-[12px] text-muted-foreground">{t("model_restart_note")}</p>
            )}
          </SettingsCard>
        ) : (
          <div className="rounded-xl border border-dashed border-border/80 px-4 py-6 text-center text-[13px] text-muted-foreground">
            {t("step_locked")}
          </div>
        )}
      </Section>

      <Section
        title={fill(t("step_n"), { n: 3 })}
        description={t("step_bench_desc")}
        actions={
          <Button size="sm" variant="outline" disabled={!ready || busy.has("bench")} onClick={measure}>
            {busy.has("bench") ? <Spinner /> : <Zap className="size-3.5" />}
            {busy.has("bench") ? t("benchmarking") : t("benchmark")}
          </Button>
        }
      >
        {bench ? (
          <SettingsCard>
            <SettingRow label={t("rtf")} description={t("bench_rtf_hint")}>
              <span
                className={cn(
                  "font-mono text-[13px] tabular-nums",
                  bench.rtf < 1 ? "text-success" : "text-destructive",
                )}
              >
                {bench.rtf.toFixed(2)}
              </span>
            </SettingRow>
            {bench.downgraded_to && (
              <SettingRow label={t("downgrade")}>
                <Badge variant="secondary" className="font-normal">
                  {t(`tier_${bench.downgraded_to.tier}`)}
                </Badge>
              </SettingRow>
            )}
          </SettingsCard>
        ) : ready ? null : (
          <div className="rounded-xl border border-dashed border-border/80 px-4 py-6 text-center text-[13px] text-muted-foreground">
            {t("step_locked")}
          </div>
        )}
      </Section>

      <Section>
        <Disclosure title={t("models_dir")} summary={snapshot.models_dir}>
          <div className="flex flex-wrap items-center justify-between gap-3 py-3">
            <p className="max-w-[44ch] text-[12px] leading-relaxed text-muted-foreground">{t("models_dir_hint")}</p>
            <Button
              size="sm"
              variant="outline"
              onClick={() =>
                void run("dir", async () => {
                  const dir = await openDialog({ directory: true })
                  if (!dir) return
                  if (!(await commit((d) => (d.models_dir = dir as string)))) return
                  // Which models are present depends on the folder, so re-read them from it.
                  await refresh()
                  toast(t("saved"))
                })
              }
            >
              <FolderOpen className="size-3.5" />
              {t("change")}
            </Button>
          </div>
        </Disclosure>
      </Section>
    </>
  )
}

function StepBadge({ n, state, label }: { n: number; state: "done" | "current" | "locked"; label: string }) {
  return (
    <div className={cn("flex items-center gap-2", state === "locked" && "opacity-45")}>
      <span
        className={cn(
          "grid size-6 shrink-0 place-items-center rounded-full text-[12px] font-semibold",
          state === "done" && "bg-success/15 text-success",
          state === "current" && "bg-primary text-primary-foreground",
          state === "locked" && "bg-muted text-muted-foreground",
        )}
      >
        {state === "done" ? <Check className="size-3.5" strokeWidth={3} /> : n}
      </span>
      <span className="hidden text-[12.5px] font-medium whitespace-nowrap sm:inline">{label}</span>
    </div>
  )
}

function HardwareSummary() {
  const { i18n, snapshot } = useStore()
  const { t } = i18n
  const hw = snapshot.hardware?.hardware
  if (!hw) return <span className="text-[12.5px] text-muted-foreground">—</span>
  const gpu = hw.gpu
    ? `${hw.gpu.name} · ${(hw.gpu.vram_mb / 1024).toFixed(1)} GB${hw.gpu.unified ? ` (${t("hardware_unified")})` : ""}`
    : t("hardware_gpu_none")
  return (
    <div className="flex items-center gap-2 text-right text-[12px] leading-relaxed text-muted-foreground">
      <Cpu className="size-3.5 shrink-0" />
      <span>
        {hw.cpu_name}
        <br />
        {hw.cpu_threads} threads · RAM {(hw.ram_mb / 1024).toFixed(0)} GB
        <br />
        {gpu}
      </span>
    </div>
  )
}

function ModelRow({
  kind,
  selectionKey,
  label,
  deviceKey,
}: {
  kind: ModelKind
  selectionKey: "asr" | "translator" | "vad"
  label: string
  deviceKey?: "asr_device" | "translator_device"
}) {
  const { i18n, snapshot, commit, progress, run, toast, refresh } = useStore()
  const { t } = i18n
  const [confirmDelete, setConfirmDelete] = React.useState(false)
  const sel = snapshot.settings.selection
  if (!sel) return null
  const current = modelById(snapshot, sel[selectionKey])
  if (!current) return null
  const models = snapshot.registry.models.filter((m) => m.kind === kind)
  const have = snapshot.downloaded.includes(current.id)
  const p = progress[current.id]

  const deviceOptions = [
    { value: "auto", label: t("run_auto") },
    ...(snapshot.gpu_build ? [{ value: "gpu", label: t("run_gpu") }] : []),
    { value: "cpu", label: t("run_cpu") },
  ]

  return (
    <>
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1.5 border-b border-border/60 py-3.5 last:border-b-0">
        <div className="flex min-w-0 items-center gap-2">
          <span className="w-32 shrink-0 text-[13px] font-medium">{label}</span>
          {/* In a narrow window the run-on select moves under the model rather than squeezing it. */}
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <InlineSelect
              ariaLabel={label}
              value={current.id}
              onChange={(id) => void commit((d) => (d.selection![selectionKey] = id))}
              options={models.map((m) => ({
                value: m.id,
                label: `${m.label} · ${formatBytes(m.size)}${snapshot.downloaded.includes(m.id) ? " ✓" : ""}`,
              }))}
              className="max-w-[24rem]"
            />
            {deviceKey && (
              <InlineSelect
                ariaLabel={t("run_on")}
                value={snapshot.settings[deviceKey]}
                onChange={(v) => void commit((d) => (d[deviceKey] = v as typeof d.asr_device))}
                options={deviceOptions}
                className="min-w-0 max-w-[7.5rem] shrink-0"
              />
            )}
            {kind === "vad" && (
              <Badge variant="outline" className="hidden font-normal text-muted-foreground sm:inline-flex">
                CPU
              </Badge>
            )}
          </div>
        </div>

        <div className="flex items-center justify-end gap-2">
          {have ? (
            <>
              <span className="inline-flex items-center gap-1 text-[12px] text-success">
                <Check className="size-3.5" strokeWidth={2.6} />
                {t("model_ready")}
              </span>
              <Button
                size="icon-xs"
                variant="ghost"
                aria-label={`${t("delete")} ${current.label}`}
                className="text-muted-foreground hover:text-destructive"
                onClick={() => setConfirmDelete(true)}
              >
                <Trash2 className="size-3.5" />
              </Button>
            </>
          ) : p ? (
            <div className="flex w-44 items-center gap-2">
              <Progress value={Math.floor((100 * p.done) / p.total)} className="h-1.5" />
              <span className="w-8 text-right font-mono text-[12px] tabular-nums text-muted-foreground">
                {Math.floor((100 * p.done) / p.total)}%
              </span>
            </div>
          ) : (
            <span className="text-[12px] text-muted-foreground">
              {t("model_missing")} · {formatBytes(current.size)}
            </span>
          )}
        </div>
      </div>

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
                  // The backend sends no event for a deletion; without this the row and Start stay "ready".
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
