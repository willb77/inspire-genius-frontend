import { dedupeLocalItems, dedupeSchools } from "../dedupeListing"

const sch = (id: number | null, name: string, city: string | null = "Belmont") => ({ id, name, city, state: "NC" })

describe("dedupeSchools", () => {
  test("same id collapses, order kept", () => {
    const out = dedupeSchools([sch(1, "A"), sch(2, "B"), sch(1, "A")])
    expect(out.map((s) => s.id)).toEqual([1, 2])
  })
  test("no id: normalized name+city+state is the key", () => {
    const out = dedupeSchools([sch(null, "Belmont Abbey College"), sch(null, "belmont abbey  college."), sch(null, "Belmont Abbey College", "Other")])
    expect(out).toHaveLength(2)
  })
  test("different schools stay", () => {
    expect(dedupeSchools([sch(1, "A"), sch(2, "A")])).toHaveLength(2)
  })
})

describe("dedupeLocalItems", () => {
  const item = (credential: string | null, title = "Nursing Program") => ({
    id: null, title, organisation: "Example CC", location: "Asheville, NC", credential,
  })
  test("identical rows collapse", () => {
    expect(dedupeLocalItems([item("RN"), item("RN")])).toHaveLength(1)
  })
  test("rows differing only by program keep the union under one row", () => {
    const out = dedupeLocalItems([item("RN"), item("LPN"), item("RN")])
    expect(out).toHaveLength(1)
    expect(out[0].credential).toBe("RN, LPN")
  })
  test("different providers stay", () => {
    expect(dedupeLocalItems([item("RN"), item("RN", "Other Program")])).toHaveLength(2)
  })
})
