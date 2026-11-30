/**
 * @jest-environment jsdom
 *
 * F3 — pay in a chosen state on "What it pays". Tries to disprove: the picker
 * appears (or a state is sent) without the server offering it; the national
 * figure is replaced rather than kept; a thin state range is shown without the
 * server's note; a failed state read blanks the page.
 */
import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { MemoryRouter, Route, Routes } from "react-router-dom"
import * as svc from "@/services/career-discovery/careerDiscovery.service"
import DiscoveryShell from "../DiscoveryShell"
import PaysPage from "../PaysPage"
import type { DiscoveryJourney, DiscoveryPays } from "@/types/career-discovery"

jest.mock("@/services/career-discovery/careerDiscovery.service")

const m = svc as jest.Mocked<typeof svc>
const B = "/vertical/career-discovery"
const ok = <T,>(data: T) => Promise.resolve({ status: true, data })

const JOURNEY: DiscoveryJourney = {
  ageBand: "13_17", ageFloor: 13, mayProceed: true, schoolLevel: null, interests: [],
  stageStatus: { land: "complete" },
  stages: [{ id: "pays", name: "What it pays", question: "?", outcome: "o", available: true, state: "not_started" }],
  nextAction: { id: "pays", name: "What it pays", question: "?", outcome: "o", available: true },
  artefactKeys: [], createdAt: null, updatedAt: null,
}

const US = { low: 70000, median: 120000, high: 210000, source: "OEWS (United States)", asOf: "2025-05" }
const NC = { low: 50000, median: 101000, high: 196000, source: "OEWS (North Carolina)", asOf: "2025-05" }

const NATIONAL: DiscoveryPays = {
  ranked: true, note: "ref",
  areas: [
    { family: "Data", affinity: 80, note: null, range: US },
    { family: "Care", affinity: 70, note: null, range: US },
  ],
}

const OFFERED: DiscoveryPays = {
  ...NATIONAL,
  localPay: { available: true, state: null, stateName: null, status: null, note: "choose" },
}

const IN_NC: DiscoveryPays = {
  ...NATIONAL,
  localPay: { available: true, state: "NC", stateName: "North Carolina", status: "ready", note: null },
  areas: [
    { ...NATIONAL.areas[0], local: { range: NC, priced: 3, of: 5, note: "Spans 3 of the 5 occupations." } },
    { ...NATIONAL.areas[1], local: { range: null, priced: 0, of: 4, note: "No published North Carolina pay." } },
  ],
}

function renderPays() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={[`${B}/pays`]}>
        <Routes>
          <Route path={B} element={<DiscoveryShell />}>
            <Route path="pays" element={<PaysPage />} />
          </Route>
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>
  )
}

beforeEach(() => {
  jest.resetAllMocks()
  m.getDiscoveryStatus.mockReturnValue(ok({ enabled: true }))
  m.getDiscoveryJourney.mockReturnValue(ok(JOURNEY))
})

test("not offered: no picker, no state lookup, today's page", async () => {
  m.getDiscoveryPays.mockReturnValue(ok(NATIONAL))
  renderPays()
  expect(await screen.findAllByText("OEWS (United States), 2025-05")).toHaveLength(2)
  expect(screen.queryByRole("combobox")).not.toBeInTheDocument()
  expect(screen.queryByText("United States")).not.toBeInTheDocument()
  expect(m.getDiscoveryLocalPays).not.toHaveBeenCalled()
})

test("offered: nothing is sent until a state is chosen; then both figures show", async () => {
  m.getDiscoveryPays.mockReturnValue(ok(OFFERED))
  m.getDiscoveryLocalPays.mockReturnValue(ok(IN_NC))
  renderPays()
  const picker = await screen.findByRole("combobox")
  expect(screen.getByText("Used only to look up pay. It isn't saved.")).toBeInTheDocument()
  expect(m.getDiscoveryLocalPays).not.toHaveBeenCalled()

  await userEvent.selectOptions(picker, "NC")
  expect(m.getDiscoveryLocalPays).toHaveBeenCalledWith("NC")

  expect(await screen.findByText("OEWS (North Carolina), 2025-05")).toBeInTheDocument()
  expect(screen.getByText("Spans 3 of the 5 occupations.")).toBeInTheDocument()
  expect(screen.getAllByText("United States")).toHaveLength(2)
  expect(screen.getAllByText("North Carolina").length).toBeGreaterThanOrEqual(2)
  // An area with no state figure says why, and keeps its national range.
  expect(screen.getByText("No published North Carolina pay.")).toBeInTheDocument()
  expect(screen.getAllByText("OEWS (United States), 2025-05")).toHaveLength(2)
})

test("a failed state read is said out loud and the national figures stay", async () => {
  m.getDiscoveryPays.mockReturnValue(ok(OFFERED))
  m.getDiscoveryLocalPays.mockRejectedValue(new Error("boom"))
  renderPays()
  await userEvent.selectOptions(await screen.findByRole("combobox"), "NC")
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Pay in this state couldn't be loaded. The United States figures still stand."
  )
  expect(screen.getAllByText("OEWS (United States), 2025-05")).toHaveLength(2)
})
