import { render, screen } from "@testing-library/react"
import { MemoryRouter } from "react-router-dom"

import PortraitPage from "../PortraitPage"
import { WhoSection } from "@/pages/career-discovery/profile/WhoSection"
import { SelfPortraitNarrative } from "@/pages/lumen/SelfPortraitNarrative"
import { DIRECTION_NARRATIVE_SOURCE } from "@/hooks/lumen/portraitNarrativeSource"
import {
  useAskDirectionPortrait,
  useDirectionPortrait,
  useDirectionPortraitDescription,
} from "@/hooks/direction-setting/usePortrait"
import {
  useAskSelfPortrait,
  useSelfPortrait,
  useSelfPortraitDescription,
} from "@/hooks/lumen/useSelfPortrait"
import { useDiscoveryPortrait } from "@/hooks/career-discovery/useCareerDiscovery"
import { useGoalsCompactLayoutEnabled } from "@/hooks/switches/useGoalsCompactLayoutEnabled"
import { useMyPrism } from "@/hooks/prism/useMyPrism"
import { askDirectionPortrait, getDirectionPortrait } from "@/services/direction-setting/portrait.service"
import { getApi } from "@/lib/agentApi"
import type { SelfPortrait } from "@/types/lumen"

/**
 * GS-4 (Dec 2026 Goals consolidation) — the journey's "Who I am" and Career
 * Discovery's "Who I am" share Self-Portrait's body.
 *
 * Two things are asserted and they must stay apart:
 *   1. UNGATED: PortraitPage reads the `direction-setting` routes and never the
 *      Lumen ones (the GS-0 bug — Lumen's routes 403 an account without `lumen`).
 *   2. GATED: the Brain-Map composition appears only when the switch reads ON.
 */

jest.mock("@/hooks/direction-setting/useJourney")
jest.mock("@/hooks/direction-setting/usePortrait")
jest.mock("@/hooks/lumen/useSelfPortrait")
jest.mock("@/hooks/prism/useMyPrism")
jest.mock("@/hooks/switches/useGoalsCompactLayoutEnabled")
jest.mock("@/hooks/career-discovery/useCareerDiscovery", () => ({
  useDiscoveryPortrait: jest.fn(),
  useAdvanceDiscovery: () => ({ mutate: jest.fn() }),
  discoveryErrorMessage: () => "nope",
}))
jest.mock("@/pages/career-discovery/discoveryContext", () => ({
  useDiscoveryContext: () => ({ journey: { mayProceed: true, stageStatus: { who: "complete" } } }),
}))
jest.mock("@/lib/agentApi", () => ({ getApi: jest.fn() }))
jest.mock("@/components/user/chat/AssistantMarkdown", () => ({
  __esModule: true,
  default: ({ text }: { text: string }) => <div data-testid="assistant-markdown">{text}</div>,
}))

const mSwitch = useGoalsCompactLayoutEnabled as jest.MockedFunction<typeof useGoalsCompactLayoutEnabled>
const mDsPortrait = useDirectionPortrait as jest.MockedFunction<typeof useDirectionPortrait>
const mDsDescribe = useDirectionPortraitDescription as jest.MockedFunction<typeof useDirectionPortraitDescription>
const mDsAsk = useAskDirectionPortrait as jest.MockedFunction<typeof useAskDirectionPortrait>
const mLumenPortrait = useSelfPortrait as jest.MockedFunction<typeof useSelfPortrait>
const mLumenDescribe = useSelfPortraitDescription as jest.MockedFunction<typeof useSelfPortraitDescription>
const mLumenAsk = useAskSelfPortrait as jest.MockedFunction<typeof useAskSelfPortrait>
const mDiscovery = useDiscoveryPortrait as jest.MockedFunction<typeof useDiscoveryPortrait>
const mMyPrism = useMyPrism as jest.MockedFunction<typeof useMyPrism>

const PORTRAIT: SelfPortrait = {
  prism: {
    dominant_quadrant: "Green",
    quadrants: { green: 80, blue: 20 },
    dimensions: { innovating: 90, initiating: 70, supporting: 30, coordinating: 10 },
    orientation: { introversion: 40, extroversion: 60 },
    score_type: "Underlying",
  },
  corroborating: [],
  convergences: [],
  tensions: [],
  headline: "Your PRISM profile leads Green.",
  instruments: ["PRISM"],
  confidence: "moderate",
  sources: { prism: true, assessments: false, resume: false, bio: false },
  coverage: "Composed from 1 source.",
}

function query(data: unknown, extra: Record<string, unknown> = {}) {
  return { data, isLoading: false, isError: false, ...extra } as never
}
const DESCRIPTION = { answer: "You lead with steadiness.", is_description: true, disclaimer: "A mirror." }
const ASK = { mutateAsync: jest.fn(), isPending: false, data: undefined } as never

beforeEach(() => {
  jest.resetAllMocks()
  mSwitch.mockReturnValue(false)
  mMyPrism.mockReturnValue({ data: undefined } as never)
  mDsPortrait.mockReturnValue(query(PORTRAIT))
  mDsDescribe.mockReturnValue(query(DESCRIPTION))
  mDsAsk.mockReturnValue(ASK)
  mLumenPortrait.mockReturnValue(query(PORTRAIT))
  mLumenDescribe.mockReturnValue(query(DESCRIPTION))
  mLumenAsk.mockReturnValue(ASK)
  mDiscovery.mockReturnValue(query(PORTRAIT))
})

const renderPortraitPage = () =>
  render(
    <MemoryRouter>
      <PortraitPage />
    </MemoryRouter>,
  )
const renderWho = () =>
  render(
    <MemoryRouter>
      <WhoSection embedded />
    </MemoryRouter>,
  )

describe("the routes (ungated)", () => {
  test.each([false, true])("PortraitPage reads the direction-setting routes, never Lumen's (switch %s)", (on) => {
    mSwitch.mockReturnValue(on)
    renderPortraitPage()
    expect(mDsPortrait).toHaveBeenCalled()
    expect(mDsDescribe).toHaveBeenCalled()
    expect(mLumenPortrait).not.toHaveBeenCalled()
    expect(mLumenDescribe).not.toHaveBeenCalled()
    expect(mLumenAsk).not.toHaveBeenCalled()
    expect(screen.getByTestId("assistant-markdown")).toHaveTextContent("You lead with steadiness.")
  })

  test("the narrative card reads Lumen's routes unless it is handed another source", () => {
    render(<SelfPortraitNarrative portrait={PORTRAIT} showAsk={false} />)
    expect(mLumenDescribe).toHaveBeenCalled()
    expect(mDsDescribe).not.toHaveBeenCalled()
  })

  test("the direction source calls the direction hooks", () => {
    render(<SelfPortraitNarrative portrait={PORTRAIT} showAsk={false} source={DIRECTION_NARRATIVE_SOURCE} />)
    expect(mDsDescribe).toHaveBeenCalled()
    expect(mLumenDescribe).not.toHaveBeenCalled()
  })

  test("the service targets /v1/agents/direction-setting/portrait, self-only (no subject in the path)", async () => {
    const get = jest.fn().mockResolvedValue({ data: { data: PORTRAIT } })
    const post = jest.fn().mockResolvedValue({ data: { data: DESCRIPTION } })
    ;(getApi as jest.Mock).mockReturnValue({ get, post })
    await getDirectionPortrait()
    await askDirectionPortrait()
    await askDirectionPortrait("  Where are my blind spots? ")
    expect(get).toHaveBeenCalledWith("/v1/agents/direction-setting/portrait")
    expect(post).toHaveBeenNthCalledWith(1, "/v1/agents/direction-setting/portrait/ask", { question: null })
    expect(post).toHaveBeenNthCalledWith(2, "/v1/agents/direction-setting/portrait/ask", {
      question: "Where are my blind spots?",
    })
  })
})

describe("the service falls back to Lumen's route on a 404 only", () => {
  const LUMEN_GET = "/v1/agents/lumen/self-portrait/me"
  const LUMEN_ASK = "/v1/agents/lumen/self-portrait/me/ask"
  const refusal = (status?: number) =>
    status === undefined
      ? Object.assign(new Error("Network Error"), { isAxiosError: true })
      : Object.assign(new Error(`status ${status}`), { isAxiosError: true, response: { status } })

  function api(over: { get?: jest.Mock; post?: jest.Mock }) {
    const get = over.get ?? jest.fn()
    const post = over.post ?? jest.fn()
    ;(getApi as jest.Mock).mockReturnValue({ get, post })
    return { get, post }
  }

  test("GET: 404 (route absent, e.g. stable before the promote) calls today's Lumen route", async () => {
    const get = jest.fn().mockRejectedValueOnce(refusal(404)).mockResolvedValueOnce({ data: { data: PORTRAIT } })
    api({ get })
    const res = await getDirectionPortrait()
    expect(res.data).toEqual(PORTRAIT)
    expect(get.mock.calls.map((c) => c[0])).toEqual(["/v1/agents/direction-setting/portrait", LUMEN_GET])
  })

  test("ASK: 404 calls Lumen's ask route with the same question (and null for the description)", async () => {
    const post = jest
      .fn()
      .mockRejectedValueOnce(refusal(404))
      .mockResolvedValueOnce({ data: { data: DESCRIPTION } })
      .mockRejectedValueOnce(refusal(404))
      .mockResolvedValueOnce({ data: { data: DESCRIPTION } })
    api({ post })
    await askDirectionPortrait()
    await askDirectionPortrait("Where are my blind spots?")
    expect(post.mock.calls.map((c) => [c[0], c[1]])).toEqual([
      ["/v1/agents/direction-setting/portrait/ask", { question: null }],
      [LUMEN_ASK, { question: null }],
      ["/v1/agents/direction-setting/portrait/ask", { question: "Where are my blind spots?" }],
      [LUMEN_ASK, { question: "Where are my blind spots?" }],
    ])
  })

  test.each([401, 403, 422, 500, 502, undefined])(
    "a %s from the new route is an error: no second request, nothing hidden",
    async (status) => {
      const get = jest.fn().mockRejectedValue(refusal(status))
      const post = jest.fn().mockRejectedValue(refusal(status))
      api({ get, post })
      await expect(getDirectionPortrait()).rejects.toMatchObject({ message: expect.any(String) })
      await expect(askDirectionPortrait("q")).rejects.toMatchObject({ message: expect.any(String) })
      expect(get).toHaveBeenCalledTimes(1)
      expect(post).toHaveBeenCalledTimes(1)
    },
  )

  test("the fallback's own refusal surfaces: an account without lumen still errors, as it does today", async () => {
    const get = jest.fn().mockRejectedValueOnce(refusal(404)).mockRejectedValueOnce(refusal(403))
    api({ get })
    await expect(getDirectionPortrait()).rejects.toMatchObject({ response: { status: 403 } })
  })

  test("a non-axios error is not mistaken for a missing route", async () => {
    const get = jest.fn().mockRejectedValue(new Error("boom"))
    api({ get })
    await expect(getDirectionPortrait()).rejects.toThrow("boom")
    expect(get).toHaveBeenCalledTimes(1)
  })
})

describe("PortraitPage composition (gated)", () => {
  test("switch ON: the Brain Map sits beside the narrative", () => {
    mSwitch.mockReturnValue(true)
    renderPortraitPage()
    expect(screen.getByTestId("portrait-map-row")).toBeInTheDocument()
    expect(screen.getByTestId("prism-radial-map")).toBeInTheDocument()
    expect(screen.getByTestId("portrait-narrative-cell")).toBeInTheDocument()
    expect(screen.queryByText("What sits underneath that")).not.toBeInTheDocument()
  })

  test("switch OFF: today's composition — the bar chart, no map", () => {
    renderPortraitPage()
    expect(screen.queryByTestId("portrait-map-row")).not.toBeInTheDocument()
    expect(screen.queryByTestId("prism-radial-map")).not.toBeInTheDocument()
    expect(screen.getByText("What sits underneath that")).toBeInTheDocument()
  })

  test("switch ON, no PRISM: explained, with the way to add one", () => {
    mSwitch.mockReturnValue(true)
    mDsPortrait.mockReturnValue(query({ ...PORTRAIT, prism: null }))
    renderPortraitPage()
    expect(screen.getByText("What this is built on so far")).toBeInTheDocument()
    expect(screen.getByRole("link", { name: /PRISM/ })).toBeInTheDocument()
    expect(screen.queryByTestId("prism-radial-map")).not.toBeInTheDocument()
  })
})

describe("Career Discovery's Who I am (gated)", () => {
  test("switch ON: the same Brain Map composition, the narrative read from direction-setting", () => {
    mSwitch.mockReturnValue(true)
    renderWho()
    expect(screen.getByTestId("portrait-map-row")).toBeInTheDocument()
    expect(screen.getByTestId("prism-radial-map")).toBeInTheDocument()
    expect(mDsDescribe).toHaveBeenCalled()
    expect(mLumenDescribe).not.toHaveBeenCalled()
  })

  test("switch OFF: today's page — the bar chart, no map, no narrative request", () => {
    renderWho()
    expect(screen.queryByTestId("portrait-map-row")).not.toBeInTheDocument()
    expect(screen.getByText("What sits underneath that")).toBeInTheDocument()
    expect(mDsDescribe).not.toHaveBeenCalled()
  })
})
