import type { Settings } from "./types"

export function applyTheme(theme: Settings["theme"]): () => void {
  const media = window.matchMedia("(prefers-color-scheme: dark)")
  const apply = () => {
    const dark = theme ? theme === "dark" : media.matches
    document.documentElement.classList.toggle("dark", dark)
    document.documentElement.style.colorScheme = dark ? "dark" : "light"
  }
  apply()
  if (theme) return () => {}
  media.addEventListener("change", apply)
  return () => media.removeEventListener("change", apply)
}
