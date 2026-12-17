// Overlay appearance settings, shared by the settings window (app.js) and the overlay (overlay.js).
// Rust keeps `Settings.overlay` opaque, so the shape of this object belongs to the UI. The defaults
// here are one source of truth: saved settings are merged over them, which also fills in options
// added by a later version.

/** Speaker colors (diarize builds), by color slot in order of first appearance: light blue, orange, green, pink,
 *  lavender, then white. No red, for color-blind viewers. */
export const SPEAKER_COLORS = ["#7fd0ff", "#ffc86b", "#9ee69e", "#f0a6f0", "#c3b1ff", "#ffffff"];

/** The appearance the overlay ships with: the same look as versions before these options existed. */
export const OVERLAY_DEFAULTS = {
  // The faint tint that shows where the subtitle area is, so the overlay can be found without
  // hovering over it. Set the opacity to 0 for a completely invisible overlay background.
  bgColor: "#808080",
  bgOpacity: 0.12,
  // Caption box: the rounded plate behind each subtitle line.
  capBgColor: "#000000",
  capOpacity: 0.55,
  // Translated text.
  fontSize: 28,
  color: "#ffffff",
  font: "system-ui, sans-serif",
  fontWeight: 400,
  lineHeight: 1.3,
  // Original text, shown above the translation.
  showSource: true,
  srcSize: 17,
  srcColor: "#cfd6e2",
  // Layout and behavior.
  lines: 10,
  linger: 10,
  align: "center",
  vAlign: "bottom",
  clickThrough: false,
};

/** Ranges enforced on load, so a hand-edited settings.json cannot push the overlay out of shape.
 *  They match the control ranges on the Subtitles page, so the readout and the slider agree. */
export const OVERLAY_LIMITS = {
  bgOpacity: [0, 1],
  capOpacity: [0, 1],
  fontSize: [12, 96],
  lineHeight: [1, 2.2],
  srcSize: [8, 48],
  lines: [1, 50],
  linger: [1, 60],
};
const OVERLAY_WEIGHTS = [400, 500, 600, 700];
const OVERLAY_ALIGNS = ["left", "center", "right"];
const OVERLAY_VALIGNS = ["top", "center", "bottom"];
const OVERLAY_COLORS = ["bgColor", "capBgColor", "color", "srcColor"];

/** Where the subtitles are: floating (the overlay window) or pinned to a screen edge, where the
 *  desktop keeps a strip free for it (Windows). Same names as `Edge` in `src-tauri/src/dock.rs`. */
export const DOCK_EDGES = ["none", "top", "bottom"];

/** Captions a pinned bar shows. A bar is a strip, not a window: it keeps the newest lines only. */
export const DOCK_LINES = 2;

/** The bar's logical height range, the same bounds Rust clamps to (`dock::HEIGHT_RANGE`). */
export const DOCK_HEIGHT_LIMITS = [72, 320];

/**
 * The bar's height in logical pixels, from the caption text it has to hold: two lines of the
 * translation (plus the original, when that is shown), with the padding the overlay page uses.
 * Rust places the window with this height, and the settings window previews it, so the strip is
 * as tall as the text and no taller — it is not a window the user can stretch.
 */
export function dockHeight(cfg) {
  const c = overlayConfig(cfg);
  const line = c.fontSize * c.lineHeight;
  const src = c.showSource ? c.srcSize * c.lineHeight : 0;
  // #lines pads 8px top and bottom, .cap 4px each, and the captions sit 6px apart.
  const height = Math.round(DOCK_LINES * (line + src + 8) + 6 * (DOCK_LINES - 1) + 16);
  // The very largest text would ask for more than the bar may take; the same bounds as Rust.
  return Math.min(DOCK_HEIGHT_LIMITS[1], Math.max(DOCK_HEIGHT_LIMITS[0], height));
}

/** A stored number, a numeric string, or NaN. `Number(null)` and `Number("")` would wrongly be 0. */
const numeric = (v) => (typeof v === "number" ? v : typeof v === "string" && v.trim() !== "" ? Number(v) : NaN);
const clamp = (v, [min, max], fallback) => (Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback);
const bool = (v, fallback) => (typeof v === "boolean" ? v : fallback);

/**
 * Merges saved settings over the defaults and normalizes them. Old versions stored the caption
 * background opacity as `bg`, and sized the original text at 0.6em of the translation; both are
 * carried over so an upgraded app looks the same.
 */
export function overlayConfig(saved) {
  const cfg = { ...OVERLAY_DEFAULTS, ...(saved || {}) };
  if (saved && saved.bg != null && saved.capOpacity == null) cfg.capOpacity = numeric(saved.bg);
  // Options that have since been removed (or renamed) do not linger in settings.json.
  for (const key of ["bg", "capRadius", "capMaxWidth", "outline", "outlineColor", "partialOpacity"]) delete cfg[key];
  for (const [key, range] of Object.entries(OVERLAY_LIMITS)) cfg[key] = clamp(numeric(cfg[key]), range, OVERLAY_DEFAULTS[key]);
  // Before srcSize existed the original text was 0.6em of the translation size, so keep that
  // proportion when an older settings file did not save one.
  if (saved && saved.srcSize == null) cfg.srcSize = clamp(Math.round(cfg.fontSize * 0.6), OVERLAY_LIMITS.srcSize, OVERLAY_DEFAULTS.srcSize);
  for (const key of OVERLAY_COLORS) if (!/^#[0-9a-f]{6}$/i.test(cfg[key])) cfg[key] = OVERLAY_DEFAULTS[key];
  cfg.fontWeight = numeric(cfg.fontWeight);
  if (!OVERLAY_WEIGHTS.includes(cfg.fontWeight)) cfg.fontWeight = OVERLAY_DEFAULTS.fontWeight;
  if (!OVERLAY_ALIGNS.includes(cfg.align)) cfg.align = OVERLAY_DEFAULTS.align;
  if (!OVERLAY_VALIGNS.includes(cfg.vAlign)) cfg.vAlign = OVERLAY_DEFAULTS.vAlign;
  cfg.showSource = bool(cfg.showSource, OVERLAY_DEFAULTS.showSource);
  cfg.clickThrough = bool(cfg.clickThrough, OVERLAY_DEFAULTS.clickThrough);
  return cfg;
}
