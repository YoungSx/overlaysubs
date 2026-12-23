// A stand-in for Tauri's webview bridge, for `npm run dev` in a plain browser.
// It is not shipped: the Vite config injects it into the dev page only (apply: "serve"), and the
// production bundle never imports it. Every command answers with plausible data so the whole
// settings window can be laid out, clicked and reviewed without a Rust build.

const now = () => Date.now() / 1000

const MODELS = [
  { id: "whisper-large-v3-turbo", kind: "asr", label: "Whisper large-v3-turbo", url: "", file: "a.bin", size: 1624555275, sha256: "", default_for: ["high"] },
  { id: "whisper-large-v3-turbo-q5_0", kind: "asr", label: "Whisper large-v3-turbo (Q5_0)", url: "", file: "b.bin", size: 574041195, sha256: "", default_for: ["mid"] },
  { id: "whisper-medium-q5_0", kind: "asr", label: "Whisper medium (Q5_0)", url: "", file: "c.bin", size: 539212467, sha256: "", default_for: [] },
  { id: "whisper-small", kind: "asr", label: "Whisper small", url: "", file: "d.bin", size: 487601967, sha256: "", default_for: ["low"] },
  { id: "whisper-base", kind: "asr", label: "Whisper base", url: "", file: "e.bin", size: 147951465, sha256: "", default_for: ["cpu"] },
  { id: "plamo-3-translate-31b-q4_k_m", kind: "translator", label: "PLaMo 3 Translate 31B (Q4_K_M)", url: "", file: "f.gguf", size: 19526590304, sha256: "", default_for: [] },
  { id: "plamo-3-translate-8b-q4_k_m", kind: "translator", label: "PLaMo 3 Translate 8B (Q4_K_M)", url: "", file: "g.gguf", size: 5280442080, sha256: "", default_for: ["high"] },
  { id: "plamo-3-translate-8b-q3_k_m", kind: "translator", label: "PLaMo 3 Translate 8B (Q3_K_M)", url: "", file: "h.gguf", size: 4310214368, sha256: "", default_for: [] },
  { id: "plamo-3-translate-2b-q4_k_m", kind: "translator", label: "PLaMo 3 Translate 2B (Q4_K_M)", url: "", file: "i.gguf", size: 1807199392, sha256: "", default_for: ["mid", "low"] },
  { id: "plamo-3-translate-0.8b-q4_k_m", kind: "translator", label: "PLaMo 3 Translate 0.8B (Q4_K_M)", url: "", file: "j.gguf", size: 573123200, sha256: "", default_for: ["cpu"] },
  { id: "silero-vad-v6.2.0", kind: "vad", label: "Silero VAD v6.2.0", url: "", file: "k.bin", size: 885098, sha256: "", default_for: [] },
]

const settings = {
  models_dir: null,
  tier: "high",
  selection: { asr: "whisper-large-v3-turbo", translator: "plamo-3-translate-8b-q4_k_m", vad: "silero-vad-v6.2.0" },
  source: { kind: "system", device: null },
  session: {
    source_lang: null,
    target_lang: "en",
    alt_target_lang: "ja",
    form: null,
    use_context: true,
    glossary: [["OverlaySubs", "OverlaySubs"]],
    topic: "",
  },
  asr_device: "auto",
  translator_device: "auto",
  asr_backend: "local",
  translator_backend: "local",
  asr_api_base_url: "https://api.openai.com/v1",
  asr_api_model: "whisper-1",
  translator_api_base_url: "https://api.openai.com/v1",
  translator_api_model: "gpt-4o-mini",
  hotkey: "CmdOrCtrl+Shift+T",
  ui_lang: "en",
  overlay: {},
  dock: { edge: "none", height: 120 },
  browser_source: false,
  browser_source_port: 17777,
  auto_update: true,
  diarize: true,
  theme: null,
}

const state = {
  // Survives a reload, so a review session can reach the settings shell without re-accepting.
  terms: localStorage.getItem("mock.terms") === "1",
  running: false,
  overlay_visible: false,
  downloaded: ["silero-vad-v6.2.0"],
  asr_api_configured: false,
  translator_api_configured: false,
  history: [
    { start_ms: 12000, end_ms: 16000, lang: "ja", source: "こんにちは、今日はよろしくお願いします。", translation: "Hello, thanks for having me today." },
    { start_ms: 17000, end_ms: 21000, lang: "ja", source: "まず最初に、このアプリの仕組みを説明します。", translation: "First, I'll explain how this app works.", speaker: 1 },
    { start_ms: 23000, end_ms: 27000, lang: "ja", source: "音声はすべてこの PC の中で処理されます。", translation: "All audio is processed inside this PC." },
  ],
}

const listeners = new Map()
const emit = (event, payload) => {
  for (const fn of listeners.get(event) ?? []) fn({ event, id: 0, payload })
}

const snapshot = () => ({
  settings: JSON.parse(JSON.stringify(settings)),
  asr_api_configured: state.asr_api_configured,
  translator_api_configured: state.translator_api_configured,
  terms_accepted: state.terms,
  registry: { models: MODELS },
  downloaded: [...state.downloaded],
  running: state.running,
  overlay_visible: state.overlay_visible,
  models_dir: "C:\\Users\\you\\AppData\\Roaming\\io.github.overlaysubs\\models",
  platform: navigator.userAgent.includes("Mac") ? "macos" : "windows",
  devices: { outputs: ["Speakers (Realtek High Definition Audio)", "Headphones (2- USB Audio)"], inputs: ["Microphone (USB Audio)"] },
  hardware: {
    version: 1,
    detected_at: now() - 86400,
    hardware: { gpu: { name: "NVIDIA GeForce RTX 4070", vram_mb: 12282, unified: false }, ram_mb: 32768, cpu_threads: 16, cpu_name: "AMD Ryzen 7 7800X3D 8-Core Processor" },
  },
  gpu_build: true,
  diarize_build: true,
  dock_available: !navigator.userAgent.includes("Mac"),
})

const TERMS = `OverlaySubs Terms of Use

1. This application transcribes and translates audio on your own computer.
2. Speech recognition runs on whisper.cpp; translation runs on PLaMo 3 Translate,
   which is governed by the PLaMo Community License (revised November 9, 2026).
3. If you publish or distribute the output, follow the PLaMo Community License and
   mind the copyright of the source content.
4. The software is provided as is, without warranty of any kind.`

const commands = {
  snapshot,
  save_settings: ({ settings: next }) => {
    Object.assign(settings, JSON.parse(JSON.stringify(next)))
    emit("settings", JSON.parse(JSON.stringify(settings)))
  },
  store_cloud_api_key: ({ kind, apiKey }) => {
    const ok = !!apiKey
    if (kind === "asr") state.asr_api_configured = ok
    else state.translator_api_configured = ok
    return ok
  },
  cloud_api_models: async ({ kind }) => {
    await new Promise((r) => setTimeout(r, 350))
    return kind === "asr"
      ? ["whisper-1", "gpt-4o-transcribe", "FunAudioLLM/SenseVoiceSmall"]
      : ["gpt-4o-mini", "gpt-4o", "Index-Translate-9B", "Qwen/Qwen2.5-7B-Instruct"]
  },
  cloud_api_test: async ({ baseUrl, apiKey, kind }) => {
    await new Promise((r) => setTimeout(r, 450))
    const configured = kind === "asr" ? state.asr_api_configured : state.translator_api_configured
    if (!baseUrl || !baseUrl.startsWith("http")) throw "E_CLOUD_URL|"
    if (!apiKey && !configured) throw "E_CLOUD_KEY_REQUIRED|"
  },
  accept_terms: () => {
    state.terms = true
    localStorage.setItem("mock.terms", "1")
  },
  audio_apps: () => [["chrome.exe", "Google Chrome"], ["spotify.exe", "Spotify"], ["zoom.exe", "Zoom"]],
  detect: () => ({
    hardware: snapshot().hardware.hardware,
    tier: "high",
    selection: { asr: "whisper-large-v3-turbo", translator: "plamo-3-translate-8b-q4_k_m", vad: "silero-vad-v6.2.0" },
  }),
  download: async ({ ids }) => {
    for (const id of ids) {
      const m = MODELS.find((x) => x.id === id)
      for (let step = 1; step <= 4; step++) {
        await new Promise((r) => setTimeout(r, 260))
        emit("download", { id, done: (m.size * step) / 4, total: m.size })
      }
      state.downloaded.push(id)
    }
    emit("running", state.running)
  },
  delete_model: ({ id }) => {
    state.downloaded = state.downloaded.filter((x) => x !== id)
  },
  benchmark: async () => {
    await new Promise((r) => setTimeout(r, 900))
    return { rtf: 0.62, downgraded_to: null }
  },
  start: () => {
    state.running = true
    state.overlay_visible = true
    emit("running", true)
    emit("overlay-visible", true)
  },
  stop: () => {
    state.running = false
    emit("running", false)
  },
  history: () => state.history,
  export_history: () => {},
  read_log: () =>
    `[2026-12-04T09:12:01Z INFO  overlaysubs] OverlaySubs 0.9.0 on Windows 11 Pro (x86_64), GPU build: true\n[2026-12-04T09:12:01Z INFO  overlaysubs] last hardware check: Some(Hardware { gpu: Some(Gpu { name: "NVIDIA GeForce RTX 4070", vram_mb: 12282, unified: false }), ram_mb: 32768, cpu_threads: 16, cpu_name: "AMD Ryzen 7 7800X3D 8-Core Processor" })\n[2026-12-04T09:12:44Z INFO  overlaysubs::engine] loading whisper-large-v3-turbo on gpu\n[2026-12-04T09:12:45Z INFO  overlaysubs::engine] loading plamo-3-translate-8b-q4_k_m on gpu\n`,
  save_log: () => {},
  terms_text: ({ lang }) => (lang === "ja" ? "OverlaySubs 利用規約\n\n1. 本アプリは、音声の文字起こしと翻訳をこの PC の中で行います。\n2. 音声認識には whisper.cpp、翻訳には PLaMo 3 Translate を使用します。" : TERMS),
  startup_error: () => null,
  open_url: (args) => console.info("[mock] open_url", args),
  show_overlay: ({ show }) => {
    state.overlay_visible = show
    emit("overlay-visible", show)
  },
  reset_overlay_position: () => {},
  set_overlay_preview: () => {},
  ui_error: ({ msg }) => console.warn("[ui_error]", msg),
  check_update: async () => {
    await new Promise((r) => setTimeout(r, 400))
    return { current: "0.9.0", latest: "0.10.0", tag: "v0.10.0", url: "https://github.com/sp-yduck/overlaysubs/releases/tag/v0.10.0", published_at: null, downloadable: true }
  },
  download_update: async () => {
    for (let step = 1; step <= 5; step++) {
      await new Promise((r) => setTimeout(r, 300))
      emit("update-download", { done: step * 20, total: 100 })
    }
  },
  install_update: () => console.info("[mock] install_update"),
}

window.__TAURI_INTERNALS__ = {
  invoke: async (cmd, args) => {
    const fn = commands[cmd]
    if (!fn) throw new Error(`mock: unknown command ${cmd}`)
    return fn(args ?? {})
  },
  transformCallback: (cb) => {
    const id = Math.floor(Math.random() * 1e9)
    window[`_${id}`] = cb
    return id
  },
  unregisterCallback: (id) => delete window[`_${id}`],
  convertFileSrc: (p) => p,
  metadata: { currentWindow: { label: "main" }, currentWebview: { windowLabel: "main", label: "main" } },
}

// The event plugin is reached through the same internals object: `listen` calls
// `plugin:event|listen`, and the host pushes events back through `_<id>`.
const eventIds = new Map()
const invokeRaw = window.__TAURI_INTERNALS__.invoke
window.__TAURI_INTERNALS__.invoke = async (cmd, args, opts) => {
  if (cmd === "plugin:event|listen") {
    const { event, handler } = args
    eventIds.set(handler, event)
    if (!listeners.has(event)) listeners.set(event, [])
    listeners.get(event).push((e) => window[`_${handler}`]?.(e))
    return 0
  }
  if (cmd === "plugin:event|unlisten") return 0
  if (cmd === "plugin:dialog|open") return "C:\\Users\\you\\Models"
  if (cmd === "plugin:dialog|save") return "C:\\Users\\you\\Desktop\\overlaysubs.srt"
  return invokeRaw(cmd, args, opts)
}

// Let the mock drive events from the console while reviewing.
window.__mockEmit = emit
console.info("%c[mock] Tauri bridge is simulated", "color:#7c3aed")
