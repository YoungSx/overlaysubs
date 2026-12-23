/**
 * The shapes `src-tauri` hands the settings window. Field names and casing mirror the Rust
 * `#[derive(Serialize)]` structs exactly; nothing here is invented on the UI side except
 * `OverlayConfig`, which Rust stores opaquely.
 */

export type Tier = "cpu" | "low" | "mid" | "high"
export type Device = "auto" | "gpu" | "cpu"
export type Backend = "local" | "cloud"
export type ModelKind = "asr" | "translator" | "vad" | "speaker" | "segmentation"
export type SourceKind = "system" | "app" | "mic"
export type JapaneseForm = "plain" | "polite"
export type Stage = "partial" | "streaming" | "final"

export interface ModelDef {
  id: string
  kind: ModelKind
  label: string
  url: string
  file: string
  size: number
  sha256: string
  default_for: Tier[]
}

export interface Registry {
  models: ModelDef[]
}

export interface Selection {
  asr: string
  translator: string
  vad: string
}

export interface Source {
  kind: SourceKind
  device: string | null
}

export interface SessionConfig {
  source_lang: string | null
  target_lang: string
  alt_target_lang: string
  form: JapaneseForm | null
  use_context: boolean
  glossary: [string, string][]
  topic: string
}

/** The overlay's appearance. Spread of `Partial` because older settings files may miss new keys. */
export interface OverlayConfig {
  bgColor: string
  bgOpacity: number
  capBgColor: string
  capOpacity: number
  fontSize: number
  color: string
  font: string
  fontWeight: number
  lineHeight: number
  showSource: boolean
  srcSize: number
  srcColor: string
  lines: number
  linger: number
  align: "left" | "center" | "right"
  vAlign: "top" | "center" | "bottom"
  clickThrough: boolean
}

export interface Settings {
  models_dir: string | null
  tier: Tier | null
  selection: Selection | null
  source: Source
  session: SessionConfig
  asr_device: Device
  translator_device: Device
  asr_backend?: Backend
  translator_backend?: Backend
  asr_api_base_url?: string
  asr_api_model?: string
  translator_api_base_url?: string
  translator_api_model?: string
  hotkey: string
  ui_lang: string
  overlay: Partial<OverlayConfig>
  browser_source: boolean
  browser_source_port: number
  auto_update: boolean
  diarize: boolean
  theme: "light" | "dark" | null
  dock: DockSpec
}

/** Pinning the subtitles to a screen edge; mirrors `dock::Spec` in `src-tauri/src/dock.rs`. */
export interface DockSpec {
  edge: "none" | "top" | "bottom"
  /** The bar's height in logical pixels, derived from the caption text (`dockHeight`). */
  height: number
}

export interface Gpu {
  name: string
  vram_mb: number
  unified: boolean
}

export interface Hardware {
  gpu: Gpu | null
  ram_mb: number
  cpu_threads: number
  cpu_name: string
}

export interface HardwareCache {
  version: number
  detected_at: number
  hardware: Hardware
}

export interface Devices {
  outputs: string[]
  inputs: string[]
}

export interface Snapshot {
  settings: Settings
  asr_api_configured?: boolean
  translator_api_configured?: boolean
  terms_accepted: boolean
  registry: Registry
  downloaded: string[]
  running: boolean
  overlay_visible: boolean
  models_dir: string
  /** `std::env::consts::OS`. */
  platform: string
  devices: Devices
  hardware: HardwareCache | null
  gpu_build: boolean
  diarize_build: boolean
  /** Whether this platform can pin the subtitles to a screen edge (`dock::available`). */
  dock_available: boolean
}

export interface Entry {
  start_ms: number
  end_ms: number
  lang: string
  source: string
  translation: string
  speaker?: number
}

export interface Detected {
  hardware: Hardware
  tier: Tier
  selection: Selection
}

export interface Bench {
  rtf: number
  downgraded_to: Detected | null
}

export interface UpdateInfo {
  current: string
  latest: string
  tag: string
  url: string
  published_at: string | null
  downloadable: boolean
}

export interface Caption {
  id: number
  stage: Stage
  lang: string
  source: string
  translation: string
  speaker?: number
  color?: number
}

export interface DownloadProgress {
  id: string
  done: number
  total: number
}

export interface UpdateProgress {
  done: number
  total: number
}

/** Every command the settings window calls, with its argument and result types. */
export interface Commands {
  snapshot: { args: Record<string, never>; result: Snapshot }
  save_settings: { args: { settings: Settings }; result: void }
  store_cloud_api_key: { args: { kind: "asr" | "translator"; api_key: string | null }; result: boolean }
  cloud_api_models: { args: { kind: "asr" | "translator"; base_url: string; api_key: string | null }; result: string[] }
  cloud_api_test: { args: { kind: "asr" | "translator"; base_url: string; model: string; api_key: string | null }; result: void }
  accept_terms: { args: Record<string, never>; result: void }
  audio_apps: { args: Record<string, never>; result: [string, string][] }
  detect: { args: Record<string, never>; result: Detected }
  download: { args: { ids: string[] }; result: void }
  delete_model: { args: { id: string }; result: void }
  benchmark: { args: Record<string, never>; result: Bench }
  start: { args: Record<string, never>; result: void }
  stop: { args: Record<string, never>; result: void }
  history: { args: Record<string, never>; result: Entry[] }
  export_history: { args: { path: string; format: "txt" | "srt"; withSource: boolean }; result: void }
  read_log: { args: Record<string, never>; result: string }
  save_log: { args: { path: string }; result: void }
  terms_text: { args: { lang: "en" | "ja" }; result: string }
  startup_error: { args: Record<string, never>; result: string | null }
  open_url: { args: { url: string }; result: void }
  show_overlay: { args: { show: boolean }; result: void }
  reset_overlay_position: { args: Record<string, never>; result: void }
  set_overlay_preview: { args: { on: boolean }; result: void }
  ui_error: { args: { msg: string }; result: void }
  check_update: { args: Record<string, never>; result: UpdateInfo | null }
  download_update: { args: Record<string, never>; result: void }
  install_update: { args: Record<string, never>; result: void }
}
