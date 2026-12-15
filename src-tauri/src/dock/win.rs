//! The Windows side of [`super`]: registering the overlay window as an AppBar and keeping its
//! strip where the shell allows it.
//!
//! The shell notifies an app bar by posting `uCallbackMessage` to its window with `ABN_POSCHANGED`
//! in `wParam`, so the overlay's window procedure is subclassed for the life of the app: the
//! notification arrives on the main thread, and the same callback recomputes the strip when the
//! display's scale changes. Everything here is called from the main thread; subclassing a window
//! from another thread is not allowed, and `SHAppBarMessage` and the window APIs are treated the
//! same way.

use super::{height, strip, Edge, Spec};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Mutex;
use tauri::{AppHandle, Manager};
use windows::core::w;
use windows::Win32::Foundation::{HWND, LPARAM, LRESULT, RECT, WPARAM};
use windows::Win32::Graphics::Gdi::{GetMonitorInfoW, MonitorFromWindow, MONITORINFO, MONITOR_DEFAULTTONEAREST};
use windows::Win32::UI::HiDpi::GetDpiForWindow;
use windows::Win32::UI::Shell::{
    DefSubclassProc, SetWindowSubclass, SHAppBarMessage, ABE_BOTTOM, ABE_TOP, ABM_NEW, ABM_QUERYPOS, ABM_REMOVE,
    ABM_SETPOS, ABN_POSCHANGED, APPBARDATA,
};
use windows::Win32::UI::WindowsAndMessaging::{
    RegisterWindowMessageW, SetWindowPos, SWP_NOACTIVATE, SWP_NOZORDER, WM_DPICHANGED,
};

/// The message the shell posts to tell us it recomputed the desktop; ours alone per process.
fn callback_message() -> u32 {
    static ID: std::sync::OnceLock<u32> = std::sync::OnceLock::new();
    *ID.get_or_init(|| unsafe { RegisterWindowMessageW(w!("OverlaySubsAppBar")) })
}

/// Whether `ABM_NEW` has run. The registration outlives every show and hide, and is given back
/// whenever the strip is not on screen.
static REGISTERED: AtomicBool = AtomicBool::new(false);
/// `ABM_SETPOS` broadcasts `ABN_POSCHANGED`, this window's among them; without this guard the two
/// would keep answering each other. All of it runs on the main thread.
static SETTLING: AtomicBool = AtomicBool::new(false);
/// The window handle, kept for both the placement and the subclass callback. A raw pointer, so it
/// carries no `Send`: it is only ever touched from the main thread, which is where both arrive.
#[derive(Clone, Copy)]
struct MainThread(HWND);
// SAFETY: every use of it runs on the thread that owns the window (see the module docs), which is
// the thread Windows requires for both the app bar messages and the subclass callback.
unsafe impl Send for MainThread {}
/// Installed once, for the life of the overlay window.
static SUBCLASSED: AtomicBool = AtomicBool::new(false);
/// What the window is being placed with. The subclass callback is handed no arguments of its own.
static SPEC: Mutex<Spec> = Mutex::new(Spec { edge: Edge::None, height: 0.0 });
/// The window whose strip the bar reserves; fixed for the process's lifetime.
static OVERLAY: Mutex<Option<MainThread>> = Mutex::new(None);

/// Places the window on the strip `spec` asks for and, while it is showing, reserves that strip
/// with the shell. The placement happens either way: the window is then already in the strip when
/// the session starts, so showing it is not a jump across the desktop — but a hidden bar reserves
/// no room, since the desktop would otherwise keep it for subtitles that are not on screen.
pub(super) fn apply(app: &AppHandle, spec: Spec, visible: bool) -> Result<(), String> {
    let Some(w) = app.get_webview_window("overlay") else { return Ok(()) };
    let hwnd = w.hwnd().map_err(|e| e.to_string())?;
    if hwnd.is_invalid() {
        return Ok(());
    }
    *OVERLAY.lock().unwrap() = Some(MainThread(hwnd));
    *SPEC.lock().unwrap() = spec;
    subclass(hwnd)?;
    if spec.edge == Edge::None {
        unregister(hwnd);
        return Ok(());
    }
    if !visible {
        unregister(hwnd);
        return place(hwnd, spec);
    }
    claim(hwnd)
}

/// The shell's notification or a DPI change, re-applied from the main thread. The spec and the
/// window are what the last [`apply`] left.
pub(super) fn request() -> Result<(), String> {
    if SETTLING.swap(true, Ordering::SeqCst) {
        return Ok(());
    }
    let result = settle();
    SETTLING.store(false, Ordering::SeqCst);
    result
}

/// Moves the window into the strip the shell approves for it.
fn settle() -> Result<(), String> {
    let Some(MainThread(hwnd)) = *OVERLAY.lock().unwrap() else { return Ok(()) };
    if !REGISTERED.load(Ordering::SeqCst) {
        return Ok(());
    }
    let spec = *SPEC.lock().unwrap();
    let (l, t, r, b) = strip_on(hwnd, spec)?;
    let mut abd = data(hwnd);
    abd.uEdge = if spec.edge == Edge::Bottom { ABE_BOTTOM } else { ABE_TOP };
    abd.rc = RECT { left: l, top: t, right: r, bottom: b };
    unsafe { SHAppBarMessage(ABM_QUERYPOS, &mut abd) };
    let approved = (abd.rc.left, abd.rc.top, abd.rc.right, abd.rc.bottom);
    let (l, t, r, b) = super::settle(spec.edge, approved, px_height(hwnd, spec));
    abd.rc = RECT { left: l, top: t, right: r, bottom: b };
    unsafe { SHAppBarMessage(ABM_SETPOS, &mut abd) };
    rect(hwnd, (l, t, r, b));
    Ok(())
}

/// Puts the window on the strip without registering it: the position is right for the next show,
/// but the desktop keeps no room for a bar that is not up.
fn place(hwnd: HWND, spec: Spec) -> Result<(), String> {
    let (l, t, r, b) = strip_on(hwnd, spec)?;
    rect(hwnd, (l, t, r, b));
    Ok(())
}

/// Registers the window as an app bar (once) and asks the shell for its strip.
fn claim(hwnd: HWND) -> Result<(), String> {
    if !REGISTERED.load(Ordering::SeqCst) {
        let mut abd = data(hwnd);
        abd.uCallbackMessage = callback_message();
        if unsafe { SHAppBarMessage(ABM_NEW, &mut abd) } == 0 {
            return Err("the desktop did not accept the subtitle bar".into());
        }
        REGISTERED.store(true, Ordering::SeqCst);
    }
    // Asked on every claim: the taskbar, another app bar or a display's scale may have changed
    // what the monitor can give us since the last one.
    settle()
}

/// Gives the strip back, if this window holds one.
fn unregister(hwnd: HWND) {
    if !REGISTERED.swap(false, Ordering::SeqCst) {
        return;
    }
    let mut abd = data(hwnd);
    unsafe { SHAppBarMessage(ABM_REMOVE, &mut abd) };
}

/// When the process quits: the shell would otherwise keep the bar's room reserved for a window
/// that is gone.
pub(super) fn release() {
    if let Some(MainThread(hwnd)) = *OVERLAY.lock().unwrap() {
        unregister(hwnd);
    }
}

/// The strip to ask for, in physical pixels on the monitor the overlay is on.
fn strip_on(hwnd: HWND, spec: Spec) -> Result<super::Px, String> {
    let mut info = MONITORINFO { cbSize: std::mem::size_of::<MONITORINFO>() as u32, ..Default::default() };
    let monitor = unsafe { MonitorFromWindow(hwnd, MONITOR_DEFAULTTONEAREST) };
    if !unsafe { GetMonitorInfoW(monitor, &mut info) }.as_bool() {
        return Err("no monitor for the subtitles".into());
    }
    let m = info.rcMonitor;
    strip(spec.edge, (m.left, m.top, m.right, m.bottom), px_height(hwnd, spec)).ok_or_else(|| "no screen edge to pin to".into())
}

/// The bar's height in the window's physical pixels.
fn px_height(hwnd: HWND, spec: Spec) -> i32 {
    let scale = unsafe { GetDpiForWindow(hwnd) }.max(96) as f64 / 96.0;
    (height(spec.height) * scale).round() as i32
}

fn rect(hwnd: HWND, (l, t, r, b): super::Px) {
    // Z-order and activation are left alone: the bar must not steal focus or fall behind the
    // desktop's windows, and Tauri set the window's topmost state for the mode it is in.
    let _ = unsafe { SetWindowPos(hwnd, None, l, t, r - l, b - t, SWP_NOACTIVATE | SWP_NOZORDER) };
}

fn data(hwnd: HWND) -> APPBARDATA {
    APPBARDATA { cbSize: std::mem::size_of::<APPBARDATA>() as u32, hWnd: hwnd, ..Default::default() }
}

fn subclass(hwnd: HWND) -> Result<(), String> {
    if SUBCLASSED.load(Ordering::SeqCst) {
        return Ok(());
    }
    if !unsafe { SetWindowSubclass(hwnd, Some(proc_), 1, 0) }.as_bool() {
        return Err("the subtitles window cannot be docked".into());
    }
    SUBCLASSED.store(true, Ordering::SeqCst);
    Ok(())
}

/// The shell and Windows, asking for the bar to settle again; everything else passes through.
unsafe extern "system" fn proc_(hwnd: HWND, msg: u32, wparam: WPARAM, lparam: LPARAM, _id: usize, _data: usize) -> LRESULT {
    let result = DefSubclassProc(hwnd, msg, wparam, lparam);
    // The shell delivers its notification in `wParam` (`lParam` is unused).
    let from_shell = msg == callback_message() && wparam.0 as u32 == ABN_POSCHANGED;
    // A DPI change is settled *after* the window procedure has resized the window to the size
    // Windows suggested; settling first would be undone by that resize. The strip is measured in
    // physical pixels, so the new scale also means a new rectangle.
    if (from_shell || msg == WM_DPICHANGED) && REGISTERED.load(Ordering::SeqCst) {
        crate::dock::resettle();
    }
    result
}
