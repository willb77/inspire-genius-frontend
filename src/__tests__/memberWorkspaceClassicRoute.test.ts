/** @jest-environment node */
import { readFileSync } from "fs"
import { join } from "path"

// The per-member workspace has a permanent "/classic" escape hatch (the static
// segment out-ranks :memberId). The manager route had it; the practitioner route
// did not, so a practitioner with a bad new-look render had no way back.
// Static on purpose: importing the whole route table drags every page in.

const source = readFileSync(join(__dirname, "..", "routes.tsx"), "utf8")

function routeLine(path: string): string | undefined {
  return source.split("\n").find((line) => line.includes(`path: "${path}"`))
}

describe("member workspace /classic escape hatch", () => {
  it("the manager route renders the classic look", () => {
    const line = routeLine("/manager/development/:memberId/classic")
    expect(line).toBeDefined()
    expect(line).toContain("<MemberDevelopmentWorkspace")
    expect(line).toContain('variant="classic"')
  })

  it("the practitioner route exists and keeps the practitioner audience", () => {
    const line = routeLine("/practitioner/development/:memberId/classic")
    expect(line).toBeDefined()
    expect(line).toContain("<MemberDevelopmentWorkspace")
    expect(line).toContain('audience="practitioner"')
    expect(line).toContain('variant="classic"')
  })

  it("the default practitioner route is unchanged (no variant)", () => {
    const line = routeLine("/practitioner/development/:memberId")
    expect(line).toContain('audience="practitioner"')
    expect(line).not.toContain("variant")
  })
})
