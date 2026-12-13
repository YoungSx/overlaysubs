import { describe, expect, it } from "vitest"
import { parseGlossary } from "./format"

describe("parseGlossary", () => {
  it("splits at the first '=' and counts the lines it cannot use", () => {
    expect(parseGlossary(" a = b \n\nx=y=z\nno pair\n=b\na=\n")).toEqual({
      pairs: [
        ["a", "b"],
        ["x", "y=z"],
      ],
      skipped: 3,
    })
  })
})
