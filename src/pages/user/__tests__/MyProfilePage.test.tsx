/**
 * `/my/profile` — My Profile (HOME-2, Dec 2026 Home Workspace).
 *
 * The page renders the REAL `<ProfilePills />` (only its data hooks and the
 * dialogs it opens are mocked), so "the pills are present" is an assertion about
 * the component Home also mounts, not about a stand-in.
 *
 * The wiring half is static, like `myDevelopmentWiring.test.ts`: `routes.tsx`
 * spells its paths literally, so the constant and the router are two copies of
 * one string, and a disagreement renders as a plausible not-found page.
 */
import fs from "fs"
import path from "path"
import type { ReactNode } from "react"
import { render, screen, within } from "@testing-library/react"
import { MemoryRouter, Route, Routes } from "react-router-dom"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { ROUTES } from "@/constants/routes"

jest.mock("@/layouts/UserLayout", () => ({
  __esModule: true,
  default: ({ children }: { children: ReactNode }) => (
    <div data-testid="user-layout">{children}</div>
  ),
}))

jest.mock("@/hooks/documents/useLatestPrism", () => ({
  useLatestPrism: () => ({
    data: { file_name: "prism.csv", has_scores: true },
    isLoading: false,
    isError: false,
    error: null,
    refetch: jest.fn(),
  }),
}))
jest.mock("@/hooks/profile/useProfile", () => ({
  useMyProfile: () => ({
    data: { personal_docs: ["resume", "bio"] },
    isLoading: false,
    isError: false,
    refetch: jest.fn(),
  }),
  profileKeys: { me: () => ["profile", "me"] },
}))
jest.mock("@/hooks/documents/useProfileMaterial", () => ({
  useProfileMaterial: () => ({ data: [], isLoading: false }),
}))
jest.mock("@/hooks/prism/usePrismReportDownload", () => ({
  useMyPrismReport: () => ({ data: { pdf_available: true } }),
  useMyPrismReportDownloadUrl: () => ({ mutateAsync: jest.fn() }),
}))
jest.mock("@/components/dashboard/v2/AddPersonalDocModal", () => ({ AddPersonalDocModal: () => null }))
jest.mock("@/components/prism/ReplacePrismDataButton", () => ({ ReplacePrismDataDialog: () => null }))
jest.mock("@/components/dashboard/v2/BehavioralMapDialog", () => ({ BehavioralMapDialog: () => null }))
jest.mock("@/components/dashboard/v2/ProfileDocViewerDialog", () => ({ ProfileDocViewerDialog: () => null }))
jest.mock("@/components/dashboard/v2/ProfileMaterialDialog", () => ({ ProfileMaterialDialog: () => null }))

import MyProfilePage from "@/pages/user/MyProfilePage"

const SRC = path.resolve(__dirname, "..", "..", "..")
const read = (rel: string) => fs.readFileSync(path.join(SRC, rel), "utf-8")

function renderAt(url: string) {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={[url]}>
        <Routes>
          <Route path={ROUTES.MY_PROFILE} element={<MyProfilePage />} />
          <Route path="*" element={<div data-testid="not-found" />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

describe("the route constant", () => {
  it("is /my/profile and is not the existing /profile page", () => {
    expect(ROUTES.MY_PROFILE).toBe("/my/profile")
    expect(ROUTES.PROFILE).toBe("/profile")
  })

  it("carries no role prefix, so ProtectedRoute lets every role through", () => {
    for (const prefix of ["/manager", "/company-admin", "/practitioner", "/distributor", "/super-admin"]) {
      expect(ROUTES.MY_PROFILE.startsWith(prefix)).toBe(false)
    }
  })
})

describe("routes.tsx", () => {
  const routes = read("routes.tsx")
  const MOUNT = '{ path: "/my/profile", element: withSuspense(<MyProfile />) }'
  const OLD_PROFILE = '{ path: "/profile", element: withSuspense(<ProfileSurface />) }'

  it("mounts the page at the constant's path, lazily, from MyProfilePage", () => {
    expect(routes).toContain(MOUNT)
    expect(routes).toContain('const MyProfile = React.lazy(() => import("@/pages/user/MyProfilePage"));')
  })

  it("mounts it inside the ProtectedRoute block, beside the other /my/* pages", () => {
    const guard = routes.indexOf("element: <ProtectedRoute />")
    const mount = routes.indexOf(MOUNT)
    expect(guard).toBeGreaterThan(-1)
    expect(mount).toBeGreaterThan(guard)
    // Same children array as /my/resume and the account-details /profile.
    expect(mount).toBeGreaterThan(routes.indexOf('{ path: "/my/resume"'))
    expect(mount).toBeLessThan(routes.indexOf(OLD_PROFILE))
  })

  it("leaves the existing /profile routes exactly as they were", () => {
    expect(routes).toContain(OLD_PROFILE)
    expect(routes).toContain('{ path: "/profile/classic", element: withSuspense(<Profile />) }')
    expect(routes.split('path: "/my/profile"').length - 1).toBe(1)
  })
})

describe("the strings", () => {
  // The locale set #912 shipped accountUi.profilePills in; the others fall back to en.
  it.each(["en", "es", "fr", "pt", "it", "pl", "cs"])("accountUi.myProfile exists in %s", (lang) => {
    const file = path.join(SRC, "..", "public", "locales", lang, "accountUi.json")
    const json = JSON.parse(fs.readFileSync(file, "utf-8")) as {
      myProfile?: { title?: string; materialTitle?: string }
    }
    expect(json.myProfile?.title?.trim()).toBeTruthy()
    expect(json.myProfile?.materialTitle?.trim()).toBeTruthy()
    if (lang === "en") {
      expect(json.myProfile).toEqual({ title: "My Profile", materialTitle: "Your profile material" })
    }
  })
})

describe("the page", () => {
  it("renders at /my/profile under the user layout, headed My Profile", () => {
    renderAt("/my/profile")
    const layout = screen.getByTestId("user-layout")
    expect(within(layout).getByRole("heading", { name: "My Profile", level: 1 })).toBeInTheDocument()
    expect(screen.queryByTestId("not-found")).toBeNull()
  })

  it("holds the five profile pills in the 'Your profile material' card", () => {
    renderAt("/my/profile")
    const page = screen.getByTestId("my-profile")
    expect(within(page).getByText("Your profile material")).toBeInTheDocument()
    for (const id of ["survey", "report", "scores", "resume", "bio"]) {
      expect(within(page).getByTestId(`profile-pill-${id}`)).toBeInTheDocument()
    }
    expect(within(page).getByTestId("profile-pill-survey")).toHaveTextContent("Request PRISM Survey")
  })

  it("is not what /profile renders", () => {
    renderAt("/profile")
    expect(screen.getByTestId("not-found")).toBeInTheDocument()
    expect(screen.queryByTestId("my-profile")).toBeNull()
  })
})
