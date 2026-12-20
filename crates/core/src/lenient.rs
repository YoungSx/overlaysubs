//! Reading a settings file that another version of the app wrote.
//!
//! A newer build can save a value this one does not know: an audio source, a tier or a display
//! option added later, read again after going back to the previous release. Failing the whole
//! file on it reset every setting, the models folder and the target language included (#80).

use serde::de::DeserializeOwned;
use serde_json::{json, Value};

/// Parses `json` as `T`. When that fails, the values `T` cannot read are left out, so they take
/// their defaults, and the keys left out are returned (`tier`, `session.form`). Text that is
/// not a JSON object `T` can be read from is still an error.
///
/// `T` and the structs inside it must default the fields a file lacks (`#[serde(default)]`):
/// that is what allows trying one key at a time. A struct that does not is left out whole.
pub fn parse<T: DeserializeOwned>(json: &str) -> Result<(T, Vec<String>), serde_json::Error> {
    let strict = match serde_json::from_str(json) {
        Ok(read) => return Ok((read, vec![])),
        Err(e) => e,
    };
    let Ok(mut value) = serde_json::from_str::<Value>(json) else { return Err(strict) };
    let mut unread = vec![];
    prune(&mut value, &|v| T::deserialize(v).is_ok(), "", &mut unread);
    serde_json::from_value(value).map(|read| (read, unread)).map_err(|_| strict)
}

/// Removes from the object `v` each key whose value `reads` rejects, after saving what it can of
/// that value the same way, and adds the keys removed to `unread`, prefixed with `path`.
fn prune(v: &mut Value, reads: &dyn Fn(&Value) -> bool, path: &str, unread: &mut Vec<String>) {
    let Value::Object(map) = v else { return };
    map.retain(|key, inner| {
        // The key on its own: the others take their defaults, so they cannot be what fails.
        let reads = |inner: &Value| reads(&json!({ key: inner }));
        if reads(inner) {
            return true;
        }
        let (path, mark) = (format!("{path}{key}"), unread.len());
        prune(inner, &reads, &format!("{path}."), unread);
        if reads(inner) {
            return true;
        }
        // Nothing in it could be kept (or it is not an object): the key goes as a whole.
        unread.truncate(mark);
        unread.push(path);
        false
    });
}

#[cfg(test)]
mod tests {
    use super::parse;
    use crate::device::Device;
    use crate::pfml::Form;
    use crate::registry::Selection;
    use crate::session::SessionConfig;
    use crate::tier::Tier;
    use serde::Deserialize;

    /// The shape of the app's settings: every field defaulted, enums at the top and one level down.
    #[derive(Debug, Default, Deserialize)]
    #[serde(default)]
    struct Settings {
        models_dir: Option<String>,
        tier: Option<Tier>,
        selection: Option<Selection>,
        asr_device: Device,
        session: SessionConfig,
    }

    // The keys below are in alphabetical order, so the order of `unread` does not depend on
    // whether serde_json keeps a map sorted or in file order (`preserve_order`).

    #[test]
    fn a_file_this_build_can_read_is_read_as_it_is() {
        let (s, unread) = parse::<Settings>(r#"{"asr_device":"gpu","models_dir":"/models","session":{"form":"polite","target_lang":"ja"},"tier":"high"}"#).unwrap();
        assert!(unread.is_empty());
        assert_eq!((s.asr_device, s.models_dir.as_deref(), s.tier), (Device::Gpu, Some("/models"), Some(Tier::High)));
        assert_eq!((s.session.form, s.session.target_lang.as_str()), (Some(Form::Polite), "ja"));
    }

    #[test]
    fn a_value_from_a_newer_build_resets_only_its_own_setting() {
        // #80: back on a release that lacks what the newer build saved. The models folder and the
        // target language are what the reset cost there.
        let (s, unread) = parse::<Settings>(r#"{"asr_device":"npu","models_dir":"/models","session":{"target_lang":"ja"},"tier":"ultra"}"#).unwrap();
        assert_eq!(unread, ["asr_device", "tier"]);
        assert_eq!((s.asr_device, s.tier), (Device::Auto, None));
        assert_eq!((s.models_dir.as_deref(), s.session.target_lang.as_str()), (Some("/models"), "ja"));
    }

    #[test]
    fn an_unknown_value_inside_the_session_keeps_the_rest_of_the_session() {
        let (s, unread) = parse::<Settings>(r#"{"session":{"form":"casual","glossary":[["PFN","Preferred Networks"]],"target_lang":"ja"}}"#).unwrap();
        assert_eq!(unread, ["session.form"]);
        assert_eq!(s.session.form, None);
        assert_eq!((s.session.glossary.len(), s.session.target_lang.as_str()), (1, "ja"));
    }

    #[test]
    fn a_struct_that_needs_all_its_fields_is_left_out_whole() {
        // Selection has no defaults: without a readable `asr` there is nothing of it to keep.
        let (s, unread) = parse::<Settings>(r#"{"selection":{"asr":5,"translator":"plamo","vad":"silero"},"tier":"mid"}"#).unwrap();
        assert_eq!(unread, ["selection"]);
        assert_eq!((s.selection, s.tier), (None, Some(Tier::Mid)));
    }

    #[test]
    fn text_that_is_not_a_settings_object_is_still_an_error() {
        assert!(parse::<Settings>(r#"{"tier":"#).is_err());
        assert!(parse::<Settings>("5").is_err());
    }
}
