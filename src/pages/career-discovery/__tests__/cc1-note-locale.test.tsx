/**
 * @jest-environment jsdom
 *
 * CC-1 residual (2026-12-01, R2). With no PRISM on file the server answers
 * `families: []` plus an English `note`. Three pages printed that note ahead of
 * their own translated copy, so a Spanish reader saw English. These tests render
 * each page in Spanish against the REAL locale bundles and a server note that is
 * obviously not translated, and assert the translated text shows and the note
 * does not. A populated list's note (the fixed decision-support line) is English
 * only, so it is shown to English readers and not to others.
 */
import fs from "fs"
import path from "path"
import { render } from "@testing-library/react"
import { MemoryRouter } from "react-router-dom"

const SERVER_NOTE = "SERVER-ENGLISH-NOTE do not show"
let mockLang = "es"

jest.mock("react-i18next", () => {
  const load = (lang: string, ns: string): Record<string, unknown> => {
    try {
      return JSON.parse(
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        require("fs").readFileSync(`${process.cwd()}/public/locales/${lang}/${ns}.json`, "utf8"),
      )
    } catch {
      return {}
    }
  }
  const dig = (b: Record<string, unknown>, key: string): string | undefined => {
    let cur: unknown = b
    for (const p of key.split(".")) {
      if (cur && typeof cur === "object" && p in (cur as Record<string, unknown>)) {
        cur = (cur as Record<string, unknown>)[p]
      } else return undefined
    }
    return typeof cur === "string" ? cur : undefined
  }
  return {
    useTranslation: (ns?: string | string[]) => {
      const defaultNs = Array.isArray(ns) ? ns[0] : ns || "common"
      return {
        t: (key: string, opts?: unknown) => {
          const o = typeof opts === "string" ? { defaultValue: opts } : ((opts as Record<string, unknown>) ?? {})
          let useNs = defaultNs
          let useKey = key
          if (key.includes(":")) {
            const [p, ...rest] = key.split(":")
            useNs = p
            useKey = rest.join(":")
          }
          let val = dig(load(mockLang, useNs), useKey) ?? (o.defaultValue as string | undefined) ?? key
          for (const [k, v] of Object.entries(o)) val = val.split(`{{${k}}}`).join(String(v))
          return val
        },
        i18n: { language: mockLang, changeLanguage: jest.fn() },
      }
    },
    Trans: ({ children }: { children: unknown }) => children,
    initReactI18next: { type: "3rdParty", init: jest.fn() },
  }
})

jest.mock("@/hooks/direction-setting/useJourney")
jest.mock("@/hooks/career-discovery/useCareerDiscovery", () => ({
  ...jest.requireActual("@/hooks/career-discovery/useCareerDiscovery"),
  useDiscoveryCareers: jest.fn(),
  useDiscoveryStatus: jest.fn(),
  useDiscoveryJourney: jest.fn(),
}))
jest.mock("../discoveryContext", () => ({ useDiscoveryContext: () => ({ journey: { mayProceed: true } }) }))
jest.mock("@/verticals/core", () => ({ useVerticalAccess: () => ({ hasAccess: true }) }))
jest.mock("@/hooks/career-exercise/useCounselorCareerExercise", () => ({ useCareerExerciseSwitch: () => "off" }))
jest.mock("@/pages/job-fit/MatchesPage", () => ({ __esModule: true, default: () => null }))
jest.mock("@/pages/job-fit/FavoritesList", () => ({ FavoritesList: () => null }))
jest.mock("@/pages/job-fit/FitHistoryPanel", () => ({ FitHistoryPanel: () => null }))
jest.mock("@/pages/job-fit/FitNav", () => ({ __esModule: true, default: () => null }))

import { useCareerAreas } from "@/hooks/direction-setting/useJourney"
import { useDiscoveryCareers, useDiscoveryJourney, useDiscoveryStatus } from "@/hooks/career-discovery/useCareerDiscovery"
import DiscoveryCareersPage from "../CareersPage"
// DS-2: Career areas reads the `goals_compact_layout` switch; these tests are about
// the layout-off page, so the switch reads off.
jest.mock("@/hooks/switches/useGoalsCompactLayoutEnabled", () => ({
  useGoalsCompactLayoutEnabled: () => false,
  useGoalsCompactLayoutStatus: () => "off",
}))

import DirectionCareersPage from "@/pages/direction-setting/CareersPage"
import JobFitHome from "@/pages/job-fit/JobFitHome"

const bundle = (lang: string, ns: string) =>
  JSON.parse(fs.readFileSync(path.join(process.cwd(), "public/locales", lang, `${ns}.json`), "utf8"))
const es = {
  discoveryEmpty: bundle("es", "careerDiscoveryPages").careersEmptyBody as string,
  fieldsEmpty: bundle("es", "jobFitPages").fieldsBody.addPrism as string,
  directionEmpty: bundle("es", "directionPages").careers.noPrismNote as string,
}

const text = () => document.body.textContent ?? ""
const wrap = (ui: React.ReactElement) => render(<MemoryRouter>{ui}</MemoryRouter>)
const careersQuery = (data: unknown) => ({ data, isLoading: false, isError: false, error: null })

beforeEach(() => {
  mockLang = "es"
  ;(useDiscoveryStatus as jest.Mock).mockReturnValue({ data: { enabled: true }, isLoading: false, isError: false })
  ;(useDiscoveryJourney as jest.Mock).mockReturnValue({ data: { mayProceed: true }, isLoading: false, isError: false })
})

describe("the three Spanish strings exist and are not English", () => {
  it("each is present and differs from its English default", () => {
    expect(es.discoveryEmpty).toBeTruthy()
    expect(es.fieldsEmpty).toBeTruthy()
    expect(es.directionEmpty).toBeTruthy()
    expect(es.discoveryEmpty).not.toBe(bundle("en", "careerDiscoveryPages").careersEmptyBody)
    expect(es.fieldsEmpty).not.toBe(bundle("en", "jobFitPages").fieldsBody.addPrism)
    expect(es.directionEmpty).not.toBe(bundle("en", "directionPages").careers.noPrismNote)
  })
})

describe("no PRISM on file, server sends an English note, reader is in Spanish", () => {
  it("Career areas (Discovery) shows the translated line, not the note", () => {
    ;(useDiscoveryCareers as jest.Mock).mockReturnValue(careersQuery({ families: [], note: SERVER_NOTE }))
    wrap(<DiscoveryCareersPage />)
    expect(text()).toContain(es.discoveryEmpty)
    expect(text()).not.toContain(SERVER_NOTE)
  })

  it("Careers, Jobs & Salary, fields section, shows the translated line, not the note", () => {
    ;(useDiscoveryCareers as jest.Mock).mockReturnValue(careersQuery({ families: [], note: SERVER_NOTE }))
    wrap(<JobFitHome />)
    expect(text()).toContain(es.fieldsEmpty)
    expect(text()).not.toContain(SERVER_NOTE)
  })

  it("Direction Setting Career areas shows the translated line, not the note", () => {
    ;(useCareerAreas as jest.Mock).mockReturnValue({
      data: { families: [], skillLadders: [], note: SERVER_NOTE },
      isLoading: false,
      isError: false,
    })
    wrap(<DirectionCareersPage />)
    expect(text()).toContain(es.directionEmpty)
    expect(text()).not.toContain(SERVER_NOTE)
  })
})

describe("a ranking with the fixed decision-support note", () => {
  const ranked = { families: [{ family: "Health", affinity: 81.4 }], note: SERVER_NOTE }

  it("is not shown to a Spanish reader", () => {
    ;(useDiscoveryCareers as jest.Mock).mockReturnValue(careersQuery(ranked))
    wrap(<DiscoveryCareersPage />)
    expect(text()).toContain("1. Health")
    expect(text()).not.toContain(SERVER_NOTE)
  })

  it("is still shown to an English reader", () => {
    mockLang = "en"
    ;(useDiscoveryCareers as jest.Mock).mockReturnValue(careersQuery(ranked))
    wrap(<DiscoveryCareersPage />)
    expect(text()).toContain(SERVER_NOTE)
  })

  it("is shown to a regional English reader (en-GB)", () => {
    mockLang = "en-GB"
    ;(useDiscoveryCareers as jest.Mock).mockReturnValue(careersQuery(ranked))
    wrap(<DiscoveryCareersPage />)
    expect(text()).toContain(SERVER_NOTE)
  })
})

describe("English readers still read the same words", () => {
  it("the empty states read as the English key text, with the note unused", () => {
    mockLang = "en"
    ;(useDiscoveryCareers as jest.Mock).mockReturnValue(careersQuery({ families: [], note: SERVER_NOTE }))
    wrap(<DiscoveryCareersPage />)
    expect(text()).toContain(bundle("en", "careerDiscoveryPages").careersEmptyBody)
    expect(text()).not.toContain(SERVER_NOTE)
  })
})
