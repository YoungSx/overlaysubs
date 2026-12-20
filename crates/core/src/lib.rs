//! Engine-agnostic logic: audio PCM conversion, per-model device selection, tier selection, cached hardware probe, model registry, PLaMo prompt, endpointing, session, export, log file, benchmark metrics, latest-release check, browser-source server, settings file from another version.
pub mod audio;
pub mod browser_source;
pub mod cache;
pub mod device;
pub mod endpoint;
pub mod export;
pub mod lenient;
pub mod logfile;
pub mod metrics;
pub mod pfml;
pub mod registry;
pub mod session;
pub mod speaker;
pub mod tier;
pub mod update;
