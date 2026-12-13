/** Fill `{name}` placeholders in a translated string. */
export function fill(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (_, key: string) => String(values[key] ?? `{${key}}`))
}

/** `m:ss` for a subtitle timestamp. */
export function clock(ms: number): string {
  const total = Math.round(ms / 1000)
  const m = Math.floor(total / 60)
  const s = total % 60
  return `${m}:${String(s).padStart(2, "0")}`
}

/** Glossary text, one "source=target" per line, split at the first "=". `skipped` counts the non-blank lines
 *  that are not such a pair, so they are not dropped unnoticed. */
export function parseGlossary(text: string): { pairs: [string, string][]; skipped: number } {
  const pairs: [string, string][] = []
  let skipped = 0
  for (const line of text.split("\n")) {
    if (!line.trim()) continue
    const i = line.indexOf("=")
    const [a, b] = [line.slice(0, i).trim(), line.slice(i + 1).trim()]
    if (i >= 0 && a && b) pairs.push([a, b])
    else skipped++
  }
  return { pairs, skipped }
}
