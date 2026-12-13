/**
 * The strings shared by the settings window and the overlay page. The module is plain JS so the
 * overlay can load it straight from `public/`; these are its types.
 */
export declare const PLAMO_LICENSE_URLS: { ja: string; en: string }
export declare const I18N: Record<string, Record<string, string>>
export declare function detectUiLang(langs: readonly string[] | undefined): string
export declare const LANGS: Record<string, string>
export declare const TARGET_LANGS: Record<string, string>
export declare function translationLang(lang: string, session: { target_lang: string; alt_target_lang: string }): string
