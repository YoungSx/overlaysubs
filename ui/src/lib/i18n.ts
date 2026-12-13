import { I18N, LANGS, TARGET_LANGS, detectUiLang, translationLang, PLAMO_LICENSE_URLS } from "../../shared/i18n.js"

export type UiLang = "en" | "ja" | "zh-hant" | "zh-hans"

export interface I18n {
  t: (key: string) => string
  lang: UiLang
  /** Turn a backend error (`E_CODE|detail`) into a localized sentence. */
  errText: (e: unknown) => string
}

const STRINGS = I18N as Record<string, Record<string, string>>

export const UI_LANGS: { value: UiLang; label: string }[] = [
  { value: "en", label: "English" },
  { value: "ja", label: "日本語" },
  { value: "zh-hant", label: "繁體中文" },
  { value: "zh-hans", label: "简体中文" },
]

export const SOURCE_LANGS = LANGS as Record<string, string>
export const TARGET_ONLY_LANGS = TARGET_LANGS as Record<string, string>

export { detectUiLang, translationLang, PLAMO_LICENSE_URLS }

export function translator(lang: string | undefined): I18n {
  const resolved = (lang && STRINGS[lang] ? lang : "en") as UiLang
  const table = STRINGS[resolved] ?? STRINGS.en
  const t = (key: string) => table[key] ?? STRINGS.en[key] ?? key
  const errText = (e: unknown) => {
    const m = /^E_([A-Z0-9_]+)(?:\|([\s\S]*))?$/.exec(String(e ?? ""))
    if (!m) return String(e ?? "")
    const key = "err_" + m[1].toLowerCase()
    const msg = t(key)
    if (msg === key) return String(e)
    return m[2] ? `${msg} (${m[2]})` : msg
  }
  return { t, lang: resolved, errText }
}
