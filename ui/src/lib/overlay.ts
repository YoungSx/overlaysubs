import {
  DOCK_EDGES,
  DOCK_LINES,
  OVERLAY_DEFAULTS as DEFAULTS,
  OVERLAY_LIMITS as LIMITS,
  dockHeight as barHeight,
  overlayConfig as normalize,
} from "../../shared/overlay-config.js"
export { SPEAKER_COLORS } from "../../shared/overlay-config.js"
import type { DockSpec, OverlayConfig } from "./types"

/** The stock appearance, as the overlay itself defines it. */
export const OVERLAY_DEFAULTS = DEFAULTS as unknown as OverlayConfig

/** Control ranges, shared with the overlay so the slider readout and the clamp agree. */
export const OVERLAY_LIMITS = LIMITS as Record<keyof OverlayConfig, [number, number]>

/** Merge saved settings over the defaults, clamp them, and drop options from older versions. */
export function overlayConfig(saved: Partial<OverlayConfig> | null | undefined): OverlayConfig {
  return normalize(saved as Record<string, unknown>) as unknown as OverlayConfig
}

/** The edges a bar can be pinned to, in the order the settings window offers them. */
export const DOCK_EDGE_CHOICES = DOCK_EDGES as DockSpec["edge"][]

/** Captions a pinned bar shows: it is a strip, so it keeps the newest ones only. */
export const DOCK_VISIBLE_LINES = DOCK_LINES as number

/** The height of the pinned bar for `cfg`, in logical pixels. */
export function dockHeight(cfg: Partial<OverlayConfig>): number {
  return barHeight(cfg as Record<string, unknown>)
}

/** `#rrggbb` and an opacity → `rgba(...)`; the caption plate and overlay tint are drawn with it. */
export function rgba(hex: string, alpha: number): string {
  const h = hex.replace("#", "")
  const full = h.length === 3 ? [...h].map((c) => c + c).join("") : h
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16) || 0)
  return `rgba(${r}, ${g}, ${b}, ${alpha})`
}

export const OVERLAY_WEIGHTS = [400, 500, 600, 700] as const
