// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest"
import { applyTheme } from "./theme"

function stubSystem(dark: boolean) {
  const listeners = new Set<() => void>()
  const media = {
    matches: dark,
    addEventListener: (_: string, fn: () => void) => listeners.add(fn),
    removeEventListener: (_: string, fn: () => void) => listeners.delete(fn),
  }
  window.matchMedia = (() => media) as unknown as typeof window.matchMedia
  return (next: boolean) => {
    media.matches = next
    listeners.forEach((fn) => fn())
  }
}

const root = document.documentElement
const isDark = () => [root.classList.contains("dark"), root.style.colorScheme]

describe("applyTheme", () => {
  afterEach(() => {
    root.className = ""
    root.style.colorScheme = ""
  })

  it("an explicit choice wins over the OS appearance", () => {
    const setSystem = stubSystem(false)
    applyTheme("dark")
    expect(isDark()).toEqual([true, "dark"])
    setSystem(false)
    expect(isDark()).toEqual([true, "dark"])

    stubSystem(true)
    applyTheme("light")
    expect(isDark()).toEqual([false, "light"])
  })

  it("null follows the OS appearance until cleaned up", () => {
    const setSystem = stubSystem(false)
    const stop = applyTheme(null)
    expect(isDark()).toEqual([false, "light"])
    setSystem(true)
    expect(isDark()).toEqual([true, "dark"])
    stop()
    setSystem(false)
    expect(isDark()).toEqual([true, "dark"])
  })
})
