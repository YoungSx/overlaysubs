//! Pinning the subtitles to a screen edge, in place of the floating window.
//!
//! On Windows a pinned bar is a real AppBar: `SHAppBarMessage` registers the overlay window with
//! the shell, which keeps the bar's strip out of the monitor's work area. Maximized, snapped and
//! tiled windows stop at the bar instead of sliding under it — the way docked Live Captions
//! behaves. `SPI_SETWORKAREA` cannot do this: Explorer recomputes every monitor's work area from
//! the taskbar and the registered app bars and ignores what an app sets there (KB4014104).
//!
//! A bar is a strip, not a window: its height comes from the caption's own metrics
//! (`dockHeight` in `ui/shared/overlay-config.js`), and it shows the newest caption alone, so it
//! cannot be stretched into a second, worse, floating window. It also drops always-on-top: the
//! desktop has already made room, and a topmost strip would cover fullscreen video. No public
//! macOS API reserves desktop space, so the bar choices are offered on Windows only, and the
//! geometry below is all this module does elsewhere.
//!
//! `Settings::dock` is kept to what this platform can hold: the file is read and every save is
//! written through [`effective`], so the window, the settings page and the overlay page all read
//! the same value and none of them has to know about the platform. A settings file carried over
//! from a Windows install therefore floats here, and the settings page offers no bar control
//! (`Snapshot::dock_available`).

use serde::{Deserialize, Serialize};
use std::sync::atomic::Ordering;
use std::sync::Mutex;
use tauri::{AppHandle, Manager};

use crate::App;

#[cfg(windows)]
mod win;

/// Which edge the subtitles are pinned to; `None` is the floating overlay.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Edge {
    #[default]
    None,
    Top,
    Bottom,
}

/// Where the subtitles go and, when pinned, how tall the strip is. Part of `Settings`, so the bar
/// is back on the next launch.
#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct Spec {
    pub edge: Edge,
    /// Logical pixels, before the display's scale.
    pub height: f64,
}

impl Default for Spec {
    fn default() -> Self {
        Self { edge: Edge::None, height: HEIGHT_RANGE.0 }
    }
}

/// The logical height range of the bar. The UI derives the height from the caption text; these
/// bounds keep a hand-edited file from leaving a sliver or taking half the screen.
pub const HEIGHT_RANGE: (f64, f64) = (72.0, 320.0);

/// The height a spec is placed with: outside the range is a mistake, not a layout to honour.
pub fn height(logical: f64) -> f64 {
    if logical.is_finite() { logical.clamp(HEIGHT_RANGE.0, HEIGHT_RANGE.1) } else { HEIGHT_RANGE.0 }
}

/// Whether this platform can reserve desktop space for a bar. Elsewhere the choice is not offered,
/// and a setting saved by a Windows install is treated as floating.
pub const fn available() -> bool {
    cfg!(windows)
}

/// The bar the platform will actually hold. A spec saved where docking is offered floats where
/// nothing reserves desktop space, so neither the window nor either page draws a strip that cannot
/// exist; `can_dock` is the platform's answer ([`available`]).
fn resolve(spec: Spec, can_dock: bool) -> Spec {
    if can_dock { spec } else { Spec::default() }
}

/// [`resolve`] for this platform. Settings are normalized through it when the file is read and
/// before every save, so what the window does and what the settings page and the overlay page
/// draw cannot disagree.
pub fn effective(spec: Spec) -> Spec {
    resolve(spec, available())
}

/// A physical-pixel rectangle, as Win32 lays it out: left, top, right, bottom.
pub type Px = (i32, i32, i32, i32);

/// The strip a bar asks for on a monitor: its full width, `height` tall at the pinned edge. For
/// the bottom edge this reaches to the monitor's own bottom, below the taskbar; the shell answers
/// with what it will allow (see [`settle`]).
pub fn strip(edge: Edge, monitor: Px, height: i32) -> Option<Px> {
    let (l, t, r, b) = monitor;
    match edge {
        Edge::Top => Some((l, t, r, t + height)),
        Edge::Bottom => Some((l, b - height, r, b)),
        Edge::None => None,
    }
}

/// The approved rectangle cut to the bar's height. `ABM_QUERYPOS` clears the edges the shell has
/// to keep free (the taskbar, other app bars) but only within the size it was asked for, so its
/// answer is re-cut here from the edge the bar is pinned to.
pub fn settle(edge: Edge, approved: Px, height: i32) -> Px {
    let (l, t, r, b) = approved;
    match edge {
        Edge::Top => (l, t, r, t + height),
        Edge::Bottom => (l, b - height, r, b),
        Edge::None => approved,
    }
}

/// The app handle, kept because the shell's window-procedure callback is handed a window and
/// nothing else, and it reports a failure the app has to show.
static APP: Mutex<Option<AppHandle>> = Mutex::new(None);

/// Called once the windows exist. The bar itself is placed by [`refresh`].
pub fn init(app: &AppHandle) {
    *APP.lock().unwrap() = Some(app.clone());
}

/// Re-applies the bar from the settings and the overlay's visibility. Idempotent and cheap, and
/// the single path every change ends at: a saved setting, the overlay shown or hidden, the
/// appearance preview starting or ending, a launch.
pub fn refresh(app: &AppHandle) {
    let queued = app.clone();
    let handle = app.clone();
    if let Err(e) = app.run_on_main_thread(move || sync(&queued)) {
        crate::report(&handle, format!("subtitles docking: {e}"));
    }
}

fn sync(app: &AppHandle) {
    let st = app.state::<App>();
    // A setting from a build that offered the bar, opened on one that cannot reserve space, has to
    // float: there is no strip to hold.
    let spec = effective(st.settings.lock().unwrap().dock);
    let visible = st.overlay_visible.load(Ordering::SeqCst);
    let docked = spec.edge != Edge::None;
    let was_docked = st.docked.load(Ordering::SeqCst);
    if docked && !was_docked {
        // Docking is flagged before the window moves: placing it on the strip reports a move, and
        // that must not be saved as where the floating overlay was left.
        st.docked.store(true, Ordering::SeqCst);
        enter_bar(app, &st);
        apply(app, spec, visible);
        return;
    }
    if !docked && was_docked {
        // The bar leaves the screen edge before the flag drops, so the move back to where the
        // overlay floats is the one that gets saved, not the strip's own placement.
        apply(app, spec, visible);
        leave_bar(app, &st);
        st.docked.store(false, Ordering::SeqCst);
        return;
    }
    apply(app, spec, visible);
}

fn apply(app: &AppHandle, spec: Spec, visible: bool) {
    #[cfg(windows)]
    if let Err(e) = win::apply(app, spec, visible) {
        crate::report(app, format!("subtitles docking: {e}"));
    }
    #[cfg(not(windows))]
    let _ = (spec, visible);
}

/// Where the overlay floated, and how large it was, when it became a bar; in desktop units (see
/// `DESKTOP_IN_POINTS`) and logical pixels. It is put back when the bar is released, so the strip's
/// placement never becomes the floating overlay's spot — not even on a profile that has no saved
/// geometry to fall back on.
#[derive(Clone, Copy)]
pub struct Floating {
    position: (f64, f64),
    size: (f64, f64),
}

/// The window becomes a bar: not topmost, and committed to the strip. The strip holds its place on
/// the desktop, so covering fullscreen video as well would only hide what the user is watching.
/// The page reads the edge from the settings it already receives, so nothing is announced to it.
fn enter_bar(app: &AppHandle, st: &App) {
    if let Some(w) = app.get_webview_window("overlay") {
        if let (Ok(p), Ok(scale), Some(size)) = (w.outer_position(), w.scale_factor(), crate::overlay_size(&w)) {
            let at = |v: i32| crate::to_desktop(v as f64, scale, crate::DESKTOP_IN_POINTS);
            *st.floating.lock().unwrap() = Some(Floating { position: (at(p.x), at(p.y)), size });
        }
        let _ = w.set_always_on_top(false);
    }
}

fn leave_bar(app: &AppHandle, st: &App) {
    if let Some(w) = app.get_webview_window("overlay") {
        let _ = w.set_always_on_top(true);
    }
    let floating = *st.floating.lock().unwrap();
    match floating {
        Some(Floating { position, size }) => {
            if let Some(w) = app.get_webview_window("overlay") {
                // The size first: the position is fitted to a display with the size it will have.
                let _ = w.set_size(tauri::LogicalSize::new(size.0, size.1));
                let _ = w.set_position(crate::desktop_position(position));
            }
        }
        // Nothing was captured because the app launched straight onto the bar: the floating spot
        // is the one saved from before that.
        None => crate::restore_saved_overlay_geometry(app),
    }
}

/// Gives the strip back when the app quits. The shell keeps a registered app bar's room reserved
/// until it is told otherwise, which would leave the desktop with a gap where the bar was.
pub fn shutdown() {
    #[cfg(windows)]
    win::release();
}

/// The shell asks for its strip again — the taskbar moved, another app bar appeared, the display's
/// scale changed — from the window procedure, outside any Tauri command. Windows only.
#[cfg(windows)]
pub(crate) fn resettle() {
    let app = APP.lock().unwrap().clone();
    let Some(app) = app else { return };
    if let Err(e) = win::request() {
        crate::report(&app, format!("subtitles docking: {e}"));
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const MONITOR: Px = (0, 0, 1920, 1080);

    #[test]
    fn a_top_bar_takes_the_top_of_the_monitor() {
        assert_eq!(strip(Edge::Top, MONITOR, 120), Some((0, 0, 1920, 120)));
    }

    #[test]
    fn a_bottom_bar_is_cut_upwards_from_the_bottom_edge() {
        assert_eq!(strip(Edge::Bottom, MONITOR, 120), Some((0, 960, 1920, 1080)));
    }

    #[test]
    fn no_edge_asks_for_no_strip() {
        assert_eq!(strip(Edge::None, MONITOR, 120), None);
    }

    #[test]
    fn a_bottom_bar_stops_above_the_taskbar() {
        // A 40 px taskbar: the shell approves a rectangle ending at 1040, so the bar is cut
        // upwards from there rather than overlapping the taskbar.
        assert_eq!(settle(Edge::Bottom, (0, 960, 1920, 1040), 120), (0, 920, 1920, 1040));
    }

    #[test]
    fn a_top_bar_keeps_the_top_edge_the_shell_approved() {
        assert_eq!(settle(Edge::Top, (0, 32, 1920, 152), 120), (0, 32, 1920, 152));
    }

    #[test]
    fn a_side_app_bar_narrows_the_strip() {
        // Another app bar on the left: the shell's answer starts at x = 60, and the bar keeps it.
        assert_eq!(settle(Edge::Top, (60, 0, 1920, 120), 120), (60, 0, 1920, 120));
    }

    #[test]
    fn a_bottom_bar_keeps_its_edge_whatever_the_shell_allowed() {
        // The shell clamped the rectangle to what the monitor had left; the bar still ends at the
        // approved bottom edge and reaches up the full height.
        assert_eq!(settle(Edge::Bottom, (0, 400, 1920, 500), 120), (0, 380, 1920, 500));
    }

    #[test]
    fn the_height_is_clamped_for_a_hand_written_file() {
        assert_eq!(height(150.0), 150.0);
        assert_eq!(height(0.0), HEIGHT_RANGE.0);
        assert_eq!(height(5000.0), HEIGHT_RANGE.1);
        // Not a height any layout computes: the floor is the safe reading, where the ceiling would
        // take a strip of the screen for nothing readable.
        assert_eq!(height(f64::NAN), HEIGHT_RANGE.0);
        assert_eq!(height(f64::INFINITY), HEIGHT_RANGE.0);
    }

    #[test]
    fn a_bar_floats_where_the_desktop_cannot_be_reserved() {
        let bar = Spec { edge: Edge::Top, height: 120.0 };
        assert_eq!(resolve(bar, true), bar);
        assert_eq!(resolve(bar, false), Spec::default());
        assert_eq!(resolve(Spec::default(), false), Spec::default());
    }

    #[test]
    fn a_settings_file_that_predates_the_bar_holds_no_bar() {
        assert_eq!(serde_json::from_str::<Spec>("{}").unwrap(), Spec::default());
        let docked: Spec = serde_json::from_str(r#"{"edge":"bottom","height":120}"#).unwrap();
        assert_eq!((docked.edge, docked.height), (Edge::Bottom, 120.0));
        assert_eq!(serde_json::to_string(&docked).unwrap(), r#"{"edge":"bottom","height":120.0}"#);
    }
}
