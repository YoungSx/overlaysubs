import { describe, expect, it } from "vitest"
import { ariaHotkey } from "./setup"

describe("ariaHotkey", () => {
  it("names the keys as aria-keyshortcuts does", () => {
    expect(ariaHotkey("CmdOrCtrl+Shift+T")).toBe("Control+Shift+T")
    expect(ariaHotkey("Option + Cmd + K")).toBe("Alt+Meta+K")
    expect(ariaHotkey("")).toBe("")
  })
})
