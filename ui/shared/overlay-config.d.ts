/** The overlay's default appearance and its normalizer, shared with the overlay page. */
export declare const OVERLAY_DEFAULTS: Record<string, unknown>
export declare const SPEAKER_COLORS: string[]
export declare const OVERLAY_LIMITS: Record<string, [number, number]>
export declare function overlayConfig(saved: Record<string, unknown> | null | undefined): Record<string, unknown>

/** Where the subtitles are; matches `Edge` in `src-tauri/src/dock.rs`. */
export declare const DOCK_EDGES: string[]
/** Captions a pinned bar shows. */
export declare const DOCK_LINES: number
/** The bar's logical height range, matching `dock::HEIGHT_RANGE` in Rust. */
export declare const DOCK_HEIGHT_LIMITS: [number, number]
/** The pinned bar's height in logical pixels, from the caption text it holds. */
export declare function dockHeight(cfg: Record<string, unknown> | null | undefined): number
