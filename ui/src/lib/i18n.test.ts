import { describe, expect, it } from "vitest"
import { I18N, translationLang } from "../../shared/i18n.js"

/**
 * The overlay and the settings window share one dictionary. A key that exists in one language but
 * not another falls back to the key itself at runtime, which is easy to miss in review; this test
 * makes the parity explicit.
 */
describe("shared strings", () => {
  const languages = Object.keys(I18N)
  const base = languages[0]

  it("ships the four languages the UI offers", () => {
    expect(languages.sort()).toEqual(["en", "ja", "zh-hans", "zh-hant"])
  })

  it.each(languages.filter((l) => l !== base))("has every %s key that %s has", (lang) => {
    const missing = Object.keys(I18N[base]).filter((key) => !(key in I18N[lang]))
    expect(missing, `missing in ${lang}`).toEqual([])
  })
})

describe("translationLang", () => {
  it("is the target, or the fallback when the speech is already in the target's language", () => {
    const session = { target_lang: "zh-hant", alt_target_lang: "ja" }
    expect(translationLang("en", session)).toBe("zh-hant")
    expect(translationLang("zh", session)).toBe("ja")
  })
})
