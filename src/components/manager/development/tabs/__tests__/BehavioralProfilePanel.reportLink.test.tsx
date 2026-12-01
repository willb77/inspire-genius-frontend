/** @jest-environment jsdom */
import { render, screen } from "@testing-library/react"
import "@testing-library/jest-dom"

import { BehavioralProfilePanel } from "../BehavioralProfilePanel"
import type { BehavioralProfile } from "@/types/development"

// PRACT-PRISM-PDF: the panel mounts the link with the member's id; whether the
// link shows is the link's own (server-decided) business, tested beside it.
jest.mock("@/components/prism/MemberPrismReportLink", () => ({
  MemberPrismReportLink: ({ memberId }: { memberId: string }) => (
    <span data-testid="report-link-for">{memberId}</span>
  ),
}))

const profile: BehavioralProfile = {
  prism: [{ id: 1, label: "Innovating", score: 80, quadrant: 1 }],
  clifton: [],
  disc: null,
  reconciliation: { headline: "", throughLine: "", discrepancies: [], confidence: "low" },
  coverage: { prism: true, clifton: false, disc: false },
} as unknown as BehavioralProfile

describe("BehavioralProfilePanel — View PRISM report link", () => {
  it("mounts the link for this member on the PRISM card", () => {
    render(<BehavioralProfilePanel profile={profile} memberId="m-42" />)
    expect(screen.getByTestId("report-link-for")).toHaveTextContent("m-42")
  })

  it("mounts no link without a member id", () => {
    render(<BehavioralProfilePanel profile={profile} />)
    expect(screen.queryByTestId("report-link-for")).not.toBeInTheDocument()
  })

  it("mounts no link when the member has not shared PRISM", () => {
    render(<BehavioralProfilePanel profile={{ ...profile, prism: [] }} notShared memberId="m-42" />)
    expect(screen.queryByTestId("report-link-for")).not.toBeInTheDocument()
  })
})
