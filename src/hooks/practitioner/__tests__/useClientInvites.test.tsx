/**
 * @jest-environment jsdom
 */
import React from "react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { act, renderHook, waitFor } from "@testing-library/react"
import {
  clientInvitesKey,
  shareOnConnectKey,
  useAcceptInviteForMe,
  useClaimClientInvite,
  useShareOnConnect,
  useClientInvites,
  useCreateClientInvite,
  useRevokeClientInvite,
  useRotateClientInvite,
} from "../useClientInvites"
import { INVITE_STORAGE_KEY } from "@/lib/practitionerInvite"

const mockClaim = jest.fn()
const mockList = jest.fn()
const mockCreate = jest.fn()
const mockRevoke = jest.fn()
const mockRotate = jest.fn()
const mockAcceptForMe = jest.fn()
const mockShare = jest.fn()
jest.mock("@/services/practitioner-invites/clientInvites.service", () => ({
  claimClientInvite: (...a: unknown[]) => mockClaim(...a),
  acceptInviteForMe: (...a: unknown[]) => mockAcceptForMe(...a),
  getShareOnConnect: () => mockShare(),
  listClientInvites: () => mockList(),
  createClientInvite: (id: string) => mockCreate(id),
  revokeClientInvite: (id: string) => mockRevoke(id),
  rotateClientInvite: (id: string) => mockRotate(id),
}))

const TOKEN = "AbCdEfGhIjKlMnOpQrStUvWxYz0123456789_-abcde"

function wrapper(qc: QueryClient) {
  return function W({ children }: { children: React.ReactNode }) {
    return <QueryClientProvider client={qc}>{children}</QueryClientProvider>
  }
}

beforeEach(() => {
  jest.clearAllMocks()
  sessionStorage.clear()
})

describe("useClaimClientInvite", () => {
  it("clears the stored token when the claim succeeds", async () => {
    sessionStorage.setItem(INVITE_STORAGE_KEY, TOKEN)
    mockClaim.mockResolvedValue({ outcome: "claimed", practitionerName: "Dr P" })
    const qc = new QueryClient()
    const { result } = renderHook(() => useClaimClientInvite(), { wrapper: wrapper(qc) })
    await act(async () => {
      await result.current.mutateAsync(TOKEN)
    })
    // Without the P-C acknowledgement the claim is today's: nothing shared.
    expect(mockClaim).toHaveBeenCalledWith(TOKEN, false)
    expect(sessionStorage.getItem(INVITE_STORAGE_KEY)).toBeNull()
  })

  it("clears the stored token when the claim is refused", async () => {
    sessionStorage.setItem(INVITE_STORAGE_KEY, TOKEN)
    mockClaim.mockResolvedValue({ outcome: "not_valid" })
    const qc = new QueryClient()
    const { result } = renderHook(() => useClaimClientInvite(), { wrapper: wrapper(qc) })
    await act(async () => {
      await result.current.mutateAsync(TOKEN)
    })
    expect(sessionStorage.getItem(INVITE_STORAGE_KEY)).toBeNull()
    await waitFor(() => expect(result.current.data).toEqual({ outcome: "not_valid" }))
  })

  it("clears the stored token even if the service throws", async () => {
    sessionStorage.setItem(INVITE_STORAGE_KEY, TOKEN)
    mockClaim.mockRejectedValue(new Error("boom"))
    const qc = new QueryClient({ defaultOptions: { mutations: { retry: false } } })
    const { result } = renderHook(() => useClaimClientInvite(), { wrapper: wrapper(qc) })
    await act(async () => {
      await result.current.mutateAsync(TOKEN).catch(() => undefined)
    })
    expect(sessionStorage.getItem(INVITE_STORAGE_KEY)).toBeNull()
  })
})

describe("practitioner hooks", () => {
  it("lists, and each mutation invalidates the list", async () => {
    mockList.mockResolvedValue({ state: "off" })
    mockCreate.mockResolvedValue({ invite: {}, invitePath: "/signup#invite=x" })
    mockRevoke.mockResolvedValue({})
    mockRotate.mockResolvedValue({ invite: {}, invitePath: "/signup#invite=y" })
    const qc = new QueryClient()
    const spy = jest.spyOn(qc, "invalidateQueries")
    const { result } = renderHook(
      () => ({
        list: useClientInvites(),
        create: useCreateClientInvite(),
        revoke: useRevokeClientInvite(),
        rotate: useRotateClientInvite(),
      }),
      { wrapper: wrapper(qc) },
    )
    await waitFor(() => expect(result.current.list.data).toEqual({ state: "off" }))
    await act(async () => {
      await result.current.create.mutateAsync("c-1")
      await result.current.revoke.mutateAsync("i-1")
      await result.current.rotate.mutateAsync("i-1")
    })
    expect(mockCreate).toHaveBeenCalledWith("c-1")
    expect(mockRevoke).toHaveBeenCalledWith("i-1")
    expect(mockRotate).toHaveBeenCalledWith("i-1")
    expect(spy).toHaveBeenCalledTimes(3)
    expect(spy).toHaveBeenCalledWith({ queryKey: clientInvitesKey })
  })
})

describe("P-C: sharing on connect", () => {
  it("passes the acknowledgement the hooks were built with", async () => {
    mockClaim.mockResolvedValue({ outcome: "claimed", practitionerName: "Dr P" })
    mockAcceptForMe.mockResolvedValue({ practitionerName: "Dr P" })
    const qc = new QueryClient()
    const { result } = renderHook(
      () => ({ claim: useClaimClientInvite(true), accept: useAcceptInviteForMe(true), plain: useAcceptInviteForMe() }),
      { wrapper: wrapper(qc) },
    )
    await act(async () => {
      await result.current.claim.mutateAsync(TOKEN)
      await result.current.accept.mutateAsync("e1")
      await result.current.plain.mutateAsync("e2")
    })
    expect(mockClaim).toHaveBeenCalledWith(TOKEN, true)
    expect(mockAcceptForMe).toHaveBeenCalledWith("e1", true)
    expect(mockAcceptForMe).toHaveBeenCalledWith("e2", false)
  })

  it("reads share-on-connect only when enabled", async () => {
    mockShare.mockResolvedValue({ shareOnConnect: true })
    const qc = new QueryClient()
    const off = renderHook(() => useShareOnConnect(false), { wrapper: wrapper(qc) })
    expect(off.result.current.fetchStatus).toBe("idle")
    expect(mockShare).not.toHaveBeenCalled()
    const on = renderHook(() => useShareOnConnect(), { wrapper: wrapper(qc) })
    await waitFor(() => expect(on.result.current.data).toEqual({ shareOnConnect: true }))
    expect(qc.getQueryData(shareOnConnectKey)).toEqual({ shareOnConnect: true })
  })
})
