/**
 * @jest-environment jsdom
 *
 * BOUNCE-1: the global `*` route waits for the stale-bundle check before it
 * gives up on an unknown path. When a newer build is live, checkForUpdate()
 * reloads THIS url, so the fallback must not navigate away first. Otherwise it
 * goes to /login exactly as before, with no `state.from`.
 */
import { act, render, screen } from "@testing-library/react"
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom"
import {
  UnknownRouteFallback,
  UNKNOWN_ROUTE_CHECK_TIMEOUT_MS,
} from "@/components/routing/UnknownRouteFallback"

const mockCheckForUpdate = jest.fn<Promise<boolean>, []>()
jest.mock("@/lib/buildVersion", () => ({
  checkForUpdate: () => mockCheckForUpdate(),
}))

jest.mock("@/components/LoadingSpinner", () => ({
  __esModule: true,
  default: () => <div data-testid="fallback-spinner" />,
}))

function LoginProbe() {
  const location = useLocation()
  return (
    <div data-testid="login-page" data-state={JSON.stringify(location.state ?? null)}>
      {location.pathname}
    </div>
  )
}

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/login" element={<LoginProbe />} />
        <Route path="*" element={<UnknownRouteFallback />} />
      </Routes>
    </MemoryRouter>,
  )
}

async function flush() {
  await act(async () => {
    await Promise.resolve()
  })
}

describe("UnknownRouteFallback (BOUNCE-1)", () => {
  afterEach(() => {
    jest.useRealTimers()
    mockCheckForUpdate.mockReset()
  })

  it("does NOT navigate when a newer build is live (the reload keeps this URL)", async () => {
    mockCheckForUpdate.mockResolvedValue(true)
    renderAt("/my/new-page")
    await flush()

    expect(mockCheckForUpdate).toHaveBeenCalled()
    expect(screen.queryByTestId("login-page")).toBeNull()
    expect(screen.getByTestId("fallback-spinner")).toBeInTheDocument()
  })

  it("waits for the check before navigating — nothing moves while it is pending", async () => {
    let settle: (v: boolean) => void = () => undefined
    mockCheckForUpdate.mockReturnValue(new Promise<boolean>((r) => (settle = r)))
    renderAt("/my/new-page")
    await flush()
    expect(screen.queryByTestId("login-page")).toBeNull()

    await act(async () => settle(false))
    expect(await screen.findByTestId("login-page")).toHaveTextContent("/login")
  })

  it("same build: goes to /login exactly as before, with NO state.from", async () => {
    mockCheckForUpdate.mockResolvedValue(false)
    renderAt("/this-does-not-exist")

    const login = await screen.findByTestId("login-page")
    expect(login).toHaveTextContent("/login")
    expect(login).toHaveAttribute("data-state", "null")
  })

  it("check fails (offline / error): goes to /login", async () => {
    mockCheckForUpdate.mockRejectedValue(new Error("offline"))
    renderAt("/foo/bar")

    expect(await screen.findByTestId("login-page")).toHaveTextContent("/login")
  })

  it("check hangs: goes to /login once the cap elapses, not before", async () => {
    jest.useFakeTimers()
    mockCheckForUpdate.mockReturnValue(new Promise<boolean>(() => undefined))
    renderAt("/my/new-page")
    await flush()

    await act(async () => {
      jest.advanceTimersByTime(UNKNOWN_ROUTE_CHECK_TIMEOUT_MS - 1)
    })
    await flush()
    expect(screen.queryByTestId("login-page")).toBeNull()

    await act(async () => {
      jest.advanceTimersByTime(1)
    })
    await flush()
    expect(screen.getByTestId("login-page")).toHaveTextContent("/login")
  })

  it("caps the wait at 3 seconds", () => {
    expect(UNKNOWN_ROUTE_CHECK_TIMEOUT_MS).toBe(3000)
  })
})
