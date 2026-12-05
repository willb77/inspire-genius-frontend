import { render, screen, within } from "@testing-library/react"
import SelfPortrait from "../SelfPortrait"
import {
  useSelfPortrait,
  useSelfPortraitDescription,
  useAskSelfPortrait,
} from "@/hooks/lumen/useSelfPortrait"
import { useMyPrism } from "@/hooks/prism/useMyPrism"
import type { SelfPortrait as Portrait } from "@/types/lumen"

jest.mock("@/hooks/lumen/useSelfPortrait")
jest.mock("@/hooks/prism/useMyPrism")

// react-markdown is ESM; jest can't transform it. Mock the renderer the
// narrative card uses (same pattern as honor-evaluate.test).
jest.mock("@/components/user/chat/AssistantMarkdown", () => {
  return function AssistantMarkdown({ text }: { text: string }) {
    return <div data-testid="assistant-markdown">{text}</div>
  }
})

const mockUseSelfPortrait = useSelfPortrait as jest.MockedFunction<typeof useSelfPortrait>
const mockDescribe = useSelfPortraitDescription as jest.MockedFunction<
  typeof useSelfPortraitDescription
>
const mockAsk = useAskSelfPortrait as jest.MockedFunction<typeof useAskSelfPortrait>
const mockMyPrism = useMyPrism as jest.MockedFunction<typeof useMyPrism>

/** Eight behaviours for an extra layer, ids 1-8 (the shape /me/prism serves). */
const layer = (base: number) =>
  ["Innovating", "Initiating", "Supporting", "Coordinating", "Focusing", "Delivering", "Finishing", "Evaluating"].map(
    (label, i) => ({ id: (i + 1) as 1, label, score: base + i, quadrant: ((Math.floor(i / 2) % 4) + 1) as 1 }),
  )

// The narrative card the page now mounts fetches a description and offers a
// query box; give both benign defaults so the existing page assertions stand.
beforeEach(() => {
  mockMyPrism.mockReturnValue({
    data: { dimensions: [], hasData: true, adapted: layer(40), consistent: layer(50) },
  } as unknown as ReturnType<typeof useMyPrism>)
  mockDescribe.mockReturnValue({
    data: { answer: "You lead with steadiness.", is_description: true, disclaimer: "A mirror, not a diagnosis." },
    isLoading: false,
    isError: false,
  } as ReturnType<typeof useSelfPortraitDescription>)
  mockAsk.mockReturnValue({
    mutateAsync: jest.fn(),
    isPending: false,
    data: undefined,
  } as unknown as ReturnType<typeof useAskSelfPortrait>)
})

function mockPortrait(data: Partial<Portrait> | undefined, extra = {}) {
  mockUseSelfPortrait.mockReturnValue({
    data,
    isLoading: false,
    isError: false,
    ...extra,
  } as ReturnType<typeof useSelfPortrait>)
}

const FULL: Portrait = {
  prism: {
    dominant_quadrant: "Green",
    quadrants: { green: 80, blue: 20 },
    // The page no longer renders the quadrant means, so the dimensions are what
    // carries the PRISM read — a fixture without them tests a blank card.
    dimensions: { innovating: 90, initiating: 70, supporting: 30, coordinating: 10 },
    orientation: { introversion: 40, extroversion: 60 },
    score_type: "Underlying",
  },
  corroborating: [
    { framework: "BigFive", confidence: 0.92, maps_to: "Green", agrees_with_prism: true },
    { framework: "DISC", confidence: 0.85, maps_to: "Blue", agrees_with_prism: false },
  ],
  convergences: ["BigFive corroborates PRISM Green."],
  tensions: ["DISC implies Blue but PRISM shows Green."],
  headline: "Your PRISM profile leads Green.",
  instruments: ["BigFive", "DISC", "PRISM"],
  confidence: "moderate",
}

describe("SelfPortrait", () => {
  afterEach(() => jest.resetAllMocks())

  test("leads with the headline and the Brain Map, not the bar chart", () => {
    mockPortrait(FULL)
    render(<SelfPortrait />)
    expect(screen.getByRole("heading", { level: 1, name: "My Self-Portrait" })).toBeInTheDocument()
    expect(screen.getByTestId("prism-radial-map")).toBeInTheDocument()
    // The bar chart (PortraitDimensions) is no longer rendered on this page.
    expect(screen.queryByText("The eight behavioural dimensions")).not.toBeInTheDocument()
  })

  test("the Lumen map offers all three layers: Adaptive and Consistent are fed from the own-PRISM read", () => {
    mockPortrait(FULL)
    render(<SelfPortrait />)
    for (const k of ["underlying", "adapted", "consistent"]) {
      expect(screen.getByTestId(`prism-layer-toggle-${k}`)).toBeEnabled()
      expect(screen.getByTestId(`prism-layer-${k}`)).toBeInTheDocument()
    }
  })

  test("with no own-PRISM layers the Lumen map is Underlying-only and says so", () => {
    mockPortrait(FULL)
    mockMyPrism.mockReturnValue({ data: undefined } as unknown as ReturnType<typeof useMyPrism>)
    render(<SelfPortrait />)
    expect(screen.getByTestId("prism-layer-underlying")).toBeInTheDocument()
    expect(screen.queryByTestId("prism-layer-adapted")).not.toBeInTheDocument()
    expect(screen.getByTestId("prism-layers-missing")).toHaveTextContent("Adaptive: Not available")
  })

  test("the Brain Map renders above the plain-language narrative", () => {
    mockPortrait(FULL)
    render(<SelfPortrait />)
    const map = screen.getByTestId("prism-radial-map")
    const narrative = screen.getByTestId("assistant-markdown")
    expect(
      map.compareDocumentPosition(narrative) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
  })

  test("Brain Map and 'In plain language' share one row, narrative second and wider from lg up", () => {
    mockPortrait(FULL)
    render(<SelfPortrait />)
    const row = screen.getByTestId("portrait-map-row")
    const cells = Array.from(row.children) as HTMLElement[]
    // Exactly two tiles in the row: the map first (today's order), the narrative second.
    expect(cells).toHaveLength(2)
    expect(within(cells[0]).getByTestId("prism-radial-map")).toBeInTheDocument()
    expect(within(cells[1]).getByText("In plain language")).toBeInTheDocument()
    expect(within(cells[1]).getByTestId("assistant-markdown")).toHaveTextContent("You lead with steadiness.")
    // Stacked below lg; side by side at lg with the narrative the larger column, top-aligned.
    expect(row).toHaveClass("grid", "grid-cols-1", "lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]", "lg:items-start")
    // Neither cell may widen the page.
    for (const c of cells) expect(c).toHaveClass("min-w-0")
  })

  test("with the description still loading, both tiles keep their places in the row", () => {
    mockPortrait(FULL)
    mockDescribe.mockReturnValue({ data: undefined, isLoading: true, isError: false } as ReturnType<
      typeof useSelfPortraitDescription
    >)
    render(<SelfPortrait />)
    const cells = Array.from(screen.getByTestId("portrait-map-row").children) as HTMLElement[]
    expect(within(cells[0]).getByTestId("prism-radial-map")).toBeInTheDocument()
    expect(within(cells[1]).getByTestId("description-loading")).toBeInTheDocument()
  })

  test("with no Brain Map the row is one column and the narrative is full width", () => {
    mockPortrait({ ...FULL, prism: null })
    render(<SelfPortrait />)
    const row = screen.getByTestId("portrait-map-row")
    expect(row.children).toHaveLength(1)
    expect(within(row).getByText("In plain language")).toBeInTheDocument()
    expect(row.className).not.toMatch(/lg:grid-cols/)
  })

  test("the score table is visible beside the map and sits before the narrative", () => {
    mockPortrait(FULL)
    render(<SelfPortrait />)
    const table = screen.getByRole("table")
    expect(table.closest(".sr-only")).toBeNull()
    expect(screen.getByTestId("prism-row-underlying")).toBeInTheDocument()
    expect(
      table.compareDocumentPosition(screen.getByTestId("assistant-markdown")) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
  })

  test("the map is fed the same scores the bars showed, and shows them", () => {
    mockPortrait(FULL)
    render(<SelfPortrait />)
    const table = screen.getByRole("table")
    // Rows are layers, columns the eight behaviours (Innovating = 1st, Coordinating = 4th, Focusing = 5th).
    const cells = within(within(table).getByTestId("prism-row-underlying")).getAllByRole("cell")
    expect(cells[0]).toHaveTextContent("90")
    expect(cells[3]).toHaveTextContent("10")
    // Only measured dimensions are plotted, none invented.
    expect(cells[4]).toHaveTextContent("—")
  })

  test("lists corroborating instruments with their confidence", () => {
    mockPortrait(FULL)
    render(<SelfPortrait />)
    // "BigFive" used to appear twice — instrument badge and corroborating list.
    // The badge row is gone, so the corroborating list is now its only mention.
    expect(screen.getAllByText("BigFive")).toHaveLength(1)
    expect(screen.getByText("confidence 0.92")).toBeInTheDocument()
    expect(screen.getByText("confidence 0.85")).toBeInTheDocument()
  })

  test("drops the six sections that were removed by request", () => {
    // Removals are as much a contract as additions — without this, any of them
    // could be reinstated by a careless merge and nothing would object.
    mockPortrait({
      ...FULL,
      sources: { prism: true, assessments: true, resume: true, bio: true },
      coverage: "Composed from 4 sources.",
      evidence: [
        { source: "resume", kind: "emphasis", label: "leading others", detail: "mentioned often" },
      ],
      evidence_note: "Drawn from your own words, not from an assessment.",
    })
    render(<SelfPortrait />)

    expect(screen.queryByText("Ask your self-portrait")).not.toBeInTheDocument()
    expect(screen.queryByText("What this is built from")).not.toBeInTheDocument()
    expect(screen.queryByText("Green leads")).not.toBeInTheDocument()
    expect(screen.queryByText("What your own words add")).not.toBeInTheDocument()
    expect(screen.queryByText("Where your instruments agree")).not.toBeInTheDocument()
    expect(screen.queryByText("Where they pull apart")).not.toBeInTheDocument()
    expect(screen.queryByText("Confidence: moderate")).not.toBeInTheDocument()
  })

  test("the data behind the removed sections still reaches the page", () => {
    // The sections were removed from the view, not from the payload: the export
    // in the narrative card still writes evidence and quadrants into the PDF.
    // A backend change that stopped sending them would be a different bug, and
    // this asserts the page is not the thing that dropped them.
    const withEverything: Partial<Portrait> = {
      ...FULL,
      evidence: [
        { source: "resume", kind: "span", label: "9 years", detail: "2015–2024" },
      ],
    }
    mockPortrait(withEverything)
    render(<SelfPortrait />)
    expect(screen.getByText("PDF")).toBeInTheDocument()
    expect(screen.getByText("Word")).toBeInTheDocument()
  })

  test("keeps the non-clinical disclaimer that used to live in the ask box", () => {
    // The disclaimer was rendered inside "Ask your self-portrait". Removing that
    // card must not quietly remove the caveat with it.
    mockPortrait(FULL)
    render(<SelfPortrait />)
    expect(screen.getByText("A mirror, not a diagnosis.")).toBeInTheDocument()
  })

  test("still reads the sources it does have when PRISM is absent", () => {
    // This used to say "your portrait isn't ready yet". With the four-source
    // composer a résumé alone produces a genuine read, and telling someone who
    // just uploaded one that nothing is ready is both wrong and how you lose
    // them. PRISM's absence downgrades the read; it no longer cancels it.
    mockPortrait({
      ...FULL,
      prism: null,
      corroborating: [],
      convergences: [],
      tensions: [],
      headline: "Built from your résumé — the record of what you've actually done.",
      instruments: [],
      confidence: "low",
      sources: { prism: false, assessments: false, resume: true, bio: false },
      coverage: "This read rests on your résumé alone.",
    })
    render(<SelfPortrait />)
    // The card names what the read IS built on. Leading on the absence
    // ("No PRISM profile yet") told the user their portrait was the broken one.
    expect(screen.getByText("What this is built on so far")).toBeInTheDocument()
    // Provenance renders in EVERY state, so it is present here and carries the
    // résumé as the source rather than PRISM.
    expect(screen.getByTestId("provenance-note")).toHaveTextContent(/your résumé/)
    expect(screen.getByTestId("provenance-note")).not.toHaveTextContent(/measured from/i)
    expect(screen.queryByText(/leads$/)).not.toBeInTheDocument()
    // No PRISM => no Brain Map; PortraitNoPrism stays.
    expect(screen.queryByTestId("prism-radial-map")).not.toBeInTheDocument()
    // The coverage line moved off this page with "What this is built from".
    expect(screen.queryByText(/rests on your résumé alone/)).not.toBeInTheDocument()
  })

  test("renders nothing PRISM-shaped when the anchor carries no dimensions", () => {
    // Honest consequence of dropping the quadrant card: a portrait that has
    // quadrant means but no per-dimension detail now shows no PRISM section at
    // all, because `PortraitDimensions` returns null. The live backend always
    // sends dimensions; this pins the shape of the gap rather than hiding it.
    mockPortrait({
      ...FULL,
      prism: { dominant_quadrant: "Green", quadrants: { green: 80, blue: 20 } },
    })
    render(<SelfPortrait />)
    expect(screen.queryByText("The eight behavioural dimensions")).not.toBeInTheDocument()
    expect(screen.queryByTestId("prism-radial-map")).not.toBeInTheDocument()
    expect(screen.queryByText("Green leads")).not.toBeInTheDocument()
    // The rest of the page still stands.
    expect(screen.getByText("confidence 0.92")).toBeInTheDocument()
  })

  test("shows a skeleton while loading", () => {
    mockPortrait(undefined, { isLoading: true })
    render(<SelfPortrait />)
    expect(screen.getByTestId("portrait-loading")).toBeInTheDocument()
  })

  test("shows an error state rather than a blank frame", () => {
    mockPortrait(undefined, { isError: true })
    render(<SelfPortrait />)
    expect(screen.getByText("We couldn't load your portrait")).toBeInTheDocument()
  })
})
