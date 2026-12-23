//! OpenAI-compatible clients for cloud speech recognition and translation.
//! API keys are held in the OS credential store and never included in settings snapshots or logs.
use overlaysubs_core::pfml::TranslateRequest;
use overlaysubs_core::session::{Asr, Transcript, Translator};
use reqwest::blocking::{multipart, Client, Response};
use reqwest::header::{ACCEPT, CONTENT_TYPE};
use serde::Deserialize;
use std::io::{BufRead, BufReader};
use std::time::Duration;
use url::Url;

const SERVICE: &str = "jp.sp-yduck.OverlaySubs";

#[derive(Debug, Clone, Copy)]
pub enum ApiKind {
    Asr,
    Translator,
}

impl ApiKind {
    fn account(self) -> &'static str {
        match self {
            Self::Asr => "cloud-api-asr",
            Self::Translator => "cloud-api-translator",
        }
    }

    pub fn parse(value: &str) -> Result<Self, String> {
        match value {
            "asr" => Ok(Self::Asr),
            "translator" => Ok(Self::Translator),
            _ => Err("E_CLOUD_CONFIG|unknown API type".into()),
        }
    }
}

/// API keys are stored in Windows Credential Manager or macOS Keychain.
#[cfg(any(target_os = "windows", target_os = "macos"))]
pub fn key(kind: ApiKind) -> Result<Option<String>, String> {
    let entry = keyring::Entry::new(SERVICE, kind.account())
        .map_err(|_| "E_CLOUD_SECRET_STORE|".to_string())?;
    match entry.get_password() {
        Ok(password) if !password.is_empty() => Ok(Some(password)),
        Ok(_) => Ok(None),
        Err(keyring::Error::NoEntry) => Ok(None),
        Err(_) => Err("E_CLOUD_SECRET_STORE|".into()),
    }
}

#[cfg(any(target_os = "windows", target_os = "macos"))]
pub fn set_key(kind: ApiKind, value: Option<&str>) -> Result<bool, String> {
    let entry = keyring::Entry::new(SERVICE, kind.account())
        .map_err(|_| "E_CLOUD_SECRET_STORE|".to_string())?;
    match value.map(str::trim).filter(|v| !v.is_empty()) {
        Some(value) => {
            entry.set_password(value).map_err(|_| "E_CLOUD_SECRET_STORE|".to_string())?;
            match entry.get_password() {
                Ok(saved) if saved == value => Ok(true),
                _ => Err("E_CLOUD_SECRET_STORE|".into()),
            }
        }
        None => match entry.delete_credential() {
            Ok(()) | Err(keyring::Error::NoEntry) => Ok(false),
            Err(_) => Err("E_CLOUD_SECRET_STORE|".into()),
        },
    }
}

#[cfg(not(any(target_os = "windows", target_os = "macos")))]
pub fn key(_: ApiKind) -> Result<Option<String>, String> {
    Err("E_CLOUD_SECRET_STORE|".into())
}

#[cfg(not(any(target_os = "windows", target_os = "macos")))]
pub fn set_key(_: ApiKind, _: Option<&str>) -> Result<bool, String> {
    Err("E_CLOUD_SECRET_STORE|".into())
}

pub fn models(base_url: &str, api_key: &str) -> Result<Vec<String>, String> {
    let client = client()?;
    let url = endpoint(base_url, "models")?;
    let response = client
        .get(url)
        .bearer_auth(api_key)
        .header(ACCEPT, "application/json")
        .send()
        .map_err(|_| "E_CLOUD_NETWORK|".to_string())?;
    let response = checked(response)?;
    let body: ModelsResponse = response
        .json()
        .map_err(|_| "E_CLOUD_RESPONSE|".to_string())?;
    let mut ids: Vec<_> = body
        .data
        .into_iter()
        .map(|m| m.id)
        .filter(|id| !id.trim().is_empty())
        .collect();
    ids.sort();
    ids.dedup();
    Ok(ids)
}

pub fn validate(base_url: &str, model: &str) -> Result<(), String> {
    validate_config(base_url, model)
}

pub struct OpenAiAsr {
    client: Client,
    url: Url,
    model: String,
    api_key: String,
}

impl OpenAiAsr {
    pub fn new(base_url: &str, model: &str, api_key: String) -> Result<Self, String> {
        validate_config(base_url, model)?;
        Ok(Self {
            client: client()?,
            url: endpoint(base_url, "audio/transcriptions")?,
            model: model.trim().into(),
            api_key,
        })
    }
}

impl Asr for OpenAiAsr {
    fn transcribe(
        &mut self,
        pcm: &[f32],
        lang: Option<&str>,
        prompt: &str,
    ) -> Result<Transcript, String> {
        let mut form = multipart::Form::new()
            .text("model", self.model.clone())
            .text("response_format", "verbose_json")
            .part(
                "file",
                multipart::Part::bytes(wav_pcm16(pcm))
                    .file_name("audio.wav")
                    .mime_str("audio/wav")
                    .map_err(|_| "E_CLOUD_CONFIG|".to_string())?,
            );
        if let Some(lang) = lang.filter(|lang| !lang.is_empty() && *lang != "auto") {
            form = form.text("language", lang.to_string());
        }
        if !prompt.is_empty() {
            form = form.text("prompt", prompt.to_string());
        }
        let response = self
            .client
            .post(self.url.clone())
            .bearer_auth(&self.api_key)
            .multipart(form)
            .send()
            .map_err(|_| "E_CLOUD_NETWORK|".to_string())?;
        let body: TranscriptionResponse = checked(response)?
            .json()
            .map_err(|_| "E_CLOUD_RESPONSE|".to_string())?;
        let text = body.text.trim().to_string();
        let language = body
            .language
            .or_else(|| lang.map(str::to_string))
            .unwrap_or_else(|| "en".into());
        Ok(Transcript {
            text,
            lang: language,
            word_ends: Vec::new(),
        })
    }
}

pub struct OpenAiTranslator {
    client: Client,
    url: Url,
    model: String,
    api_key: String,
}

impl OpenAiTranslator {
    pub fn new(base_url: &str, model: &str, api_key: String) -> Result<Self, String> {
        validate_config(base_url, model)?;
        Ok(Self {
            client: client()?,
            url: endpoint(base_url, "chat/completions")?,
            model: model.trim().into(),
            api_key,
        })
    }
}

impl Translator for OpenAiTranslator {
    fn translate(
        &mut self,
        req: &TranslateRequest,
        on_piece: &mut dyn FnMut(&str),
    ) -> Result<String, String> {
        let mut system = format!(
            "Translate from {} to {}. Return only the translation, with no explanation.",
            req.source_lang.unwrap_or("the detected source language"),
            req.target_lang
        );
        if let Some(form) = req.form {
            system.push_str(match form {
                overlaysubs_core::pfml::Form::Plain => " Use plain Japanese style.",
                overlaysubs_core::pfml::Form::Polite => " Use polite Japanese style.",
            });
        }
        if let Some(context) = req.context.filter(|s| !s.trim().is_empty()) {
            system.push_str(" Topic context: ");
            system.push_str(context.trim());
        }
        if !req.glossary.is_empty() {
            system.push_str(" Follow this glossary when applicable: ");
            for (i, (source, target)) in req.glossary.iter().enumerate() {
                if i > 0 {
                    system.push_str(", ");
                }
                system.push_str(source);
                system.push_str(" = ");
                system.push_str(target);
            }
        }
        let mut messages = vec![serde_json::json!({"role":"system", "content":system})];
        for (source, translation) in req.history {
            messages.push(serde_json::json!({"role":"user", "content":source}));
            messages.push(serde_json::json!({"role":"assistant", "content":translation}));
        }
        messages.push(serde_json::json!({"role":"user", "content":req.text}));
        let response = self
            .client
            .post(self.url.clone())
            .bearer_auth(&self.api_key)
            .header(ACCEPT, "text/event-stream")
            .json(&serde_json::json!({"model": self.model, "messages": messages, "stream": true}))
            .send()
            .map_err(|_| "E_CLOUD_NETWORK|".to_string())?;
        let response = checked(response)?;
        let is_sse = response.headers().get(CONTENT_TYPE).and_then(|v| v.to_str().ok()).is_some_and(|v| v.to_ascii_lowercase().starts_with("text/event-stream"));
        if !is_sse {
            let body: ChatResponse = response.json().map_err(|_| "E_CLOUD_RESPONSE|".to_string())?;
            let text = body.choices.first().and_then(|c| c.message.content.as_deref()).unwrap_or("").trim().to_string();
            if text.is_empty() { return Err("E_CLOUD_EMPTY|".into()); }
            on_piece(&text);
            return Ok(text);
        }
        let mut out = String::new();
        for line in BufReader::new(response).lines() {
            let line = line.map_err(|_| "E_CLOUD_RESPONSE|".to_string())?;
            let Some(data) = line.strip_prefix("data:").map(str::trim) else {
                continue;
            };
            if data == "[DONE]" {
                break;
            }
            if data.is_empty() {
                continue;
            }
            let event: ChatChunk =
                serde_json::from_str(data).map_err(|_| "E_CLOUD_RESPONSE|".to_string())?;
            if let Some(piece) = event
                .choices
                .first()
                .and_then(|c| c.delta.content.as_deref())
                .filter(|s| !s.is_empty())
            {
                out.push_str(piece);
                on_piece(piece);
            }
            if event
                .choices
                .first()
                .is_some_and(|c| c.finish_reason.as_deref() == Some("content_filter"))
            {
                return Err("E_CLOUD_FILTERED|".into());
            }
        }
        if out.trim().is_empty() {
            Err("E_CLOUD_EMPTY|".into())
        } else {
            Ok(out.trim().to_string())
        }
    }
}

fn client() -> Result<Client, String> {
    Client::builder()
        .connect_timeout(Duration::from_secs(10))
        .timeout(Duration::from_secs(90))
        .build()
        .map_err(|_| "E_CLOUD_CONFIG|".into())
}

fn validate_config(base_url: &str, model: &str) -> Result<(), String> {
    if model.trim().is_empty() || base_url.trim().is_empty() {
        return Err("E_CLOUD_CONFIG|".into());
    }
    let url = Url::parse(base_url.trim()).map_err(|_| "E_CLOUD_URL|".to_string())?;
    if url.username() != ""
        || url.password().is_some()
        || url.query().is_some()
        || url.fragment().is_some()
    {
        return Err("E_CLOUD_URL|".into());
    }
    if url.scheme() != "https"
        && !(url.scheme() == "http"
            && matches!(url.host_str(), Some("localhost" | "127.0.0.1" | "::1")))
    {
        return Err("E_CLOUD_HTTPS|".into());
    }
    Ok(())
}

fn endpoint(base_url: &str, path: &str) -> Result<Url, String> {
    validate_config(base_url, "model")?;
    let mut url = Url::parse(base_url.trim()).map_err(|_| "E_CLOUD_URL|".to_string())?;
    let base_path = url.path().trim_end_matches('/');
    url.set_path(&format!("{base_path}/{path}"));
    Ok(url)
}

fn checked(response: Response) -> Result<Response, String> {
    if response.status().is_success() {
        Ok(response)
    } else {
        let status = response.status().as_u16();
        let detail = response
            .text()
            .ok()
            .and_then(|body| provider_error_detail(&body))
            .unwrap_or_default();
        if detail.is_empty() {
            Err(format!("E_CLOUD_HTTP|{status}"))
        } else {
            Err(format!("E_CLOUD_HTTP|{status}|{detail}"))
        }
    }
}

fn provider_error_detail(body: &str) -> Option<String> {
    let value = serde_json::from_str::<serde_json::Value>(body).ok()?;
    let detail = ["message", "error", "detail", "msg"]
        .into_iter()
        .find_map(|key| value.get(key).and_then(serde_json::Value::as_str))?;
    let detail: String = detail
        .chars()
        .filter(|c| *c != '\r' && *c != '\n')
        .take(240)
        .collect();
    (!detail.is_empty()).then_some(detail)
}

fn wav_pcm16(pcm: &[f32]) -> Vec<u8> {
    let data_len = pcm.len().saturating_mul(2).min(u32::MAX as usize) as u32;
    let mut wav = Vec::with_capacity(44 + data_len as usize);
    wav.extend_from_slice(b"RIFF");
    wav.extend_from_slice(&(36u32.saturating_add(data_len)).to_le_bytes());
    wav.extend_from_slice(b"WAVEfmt ");
    wav.extend_from_slice(&16u32.to_le_bytes());
    wav.extend_from_slice(&1u16.to_le_bytes());
    wav.extend_from_slice(&1u16.to_le_bytes());
    wav.extend_from_slice(&16_000u32.to_le_bytes());
    wav.extend_from_slice(&32_000u32.to_le_bytes());
    wav.extend_from_slice(&2u16.to_le_bytes());
    wav.extend_from_slice(&16u16.to_le_bytes());
    wav.extend_from_slice(b"data");
    wav.extend_from_slice(&data_len.to_le_bytes());
    for &sample in pcm.iter().take(data_len as usize / 2) {
        let value =
            (sample.clamp(-1.0, 1.0) * if sample < 0.0 { 32768.0 } else { 32767.0 }).round() as i16;
        wav.extend_from_slice(&value.to_le_bytes());
    }
    wav
}

#[derive(Deserialize)]
struct ModelsResponse {
    data: Vec<ModelItem>,
}
#[derive(Deserialize)]
struct ModelItem {
    id: String,
}
#[derive(Deserialize)]
struct TranscriptionResponse {
    text: String,
    language: Option<String>,
}
#[derive(Deserialize)]
struct ChatChunk {
    choices: Vec<ChatChoice>,
}
#[derive(Deserialize)]
struct ChatResponse { choices: Vec<ChatResponseChoice> }
#[derive(Deserialize)]
struct ChatResponseChoice { message: ChatDelta }
#[derive(Deserialize)]
struct ChatChoice {
    delta: ChatDelta,
    finish_reason: Option<String>,
}
#[derive(Deserialize, Default)]
struct ChatDelta {
    content: Option<String>,
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn builds_mono_16khz_pcm16_wav() {
        let wav = wav_pcm16(&[-1.0, 0.0, 1.0]);
        assert_eq!(&wav[..4], b"RIFF");
        assert_eq!(&wav[8..16], b"WAVEfmt ");
        assert_eq!(u32::from_le_bytes(wav[24..28].try_into().unwrap()), 16_000);
        assert_eq!(u16::from_le_bytes(wav[22..24].try_into().unwrap()), 1);
        assert_eq!(
            i16::from_le_bytes(wav[44..46].try_into().unwrap()),
            i16::MIN
        );
        assert_eq!(
            i16::from_le_bytes(wav[48..50].try_into().unwrap()),
            i16::MAX
        );
    }

    #[test]
    fn requires_tls_except_for_loopback_services() {
        assert!(validate_config("https://example.test/v1", "asr-model").is_ok());
        assert!(validate_config("http://127.0.0.1:8080/v1", "asr-model").is_ok());
        assert!(validate_config("http://example.test/v1", "asr-model").is_err());
        assert!(validate_config("https://user:pass@example.test/v1", "asr-model").is_err());
    }

    #[test]
    fn appends_openai_paths_to_base_path() {
        assert_eq!(
            endpoint("https://example.test/v1/", "chat/completions")
                .unwrap()
                .as_str(),
            "https://example.test/v1/chat/completions"
        );
    }

    #[test]
    fn extracts_provider_error_without_returning_the_full_body() {
        assert_eq!(
            provider_error_detail(r#"{"code":30001,"message":"insufficient balance"}"#),
            Some("insufficient balance".into())
        );
        assert_eq!(provider_error_detail(r#"{"message":"line 1\nline 2"}"#), Some("line 1line 2".into()));
        assert_eq!(provider_error_detail("not json"), None);
    }
}
