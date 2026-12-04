import { act, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { toast } from "sonner";
import {
  useSetTalentStudioPerson,
  useSetTalentStudioRole,
  useTalentStudioPerson,
  useTalentStudioState,
} from "@/hooks/super-admin/talent-studio/useTalentStudioAdmin";
import * as svc from "@/services/super-admin/talent-studio/talentStudioAdmin.service";

jest.mock("@/services/super-admin/talent-studio/talentStudioAdmin.service", () => ({
  getTalentStudioState: jest.fn(),
  setTalentStudioRole: jest.fn(),
  getTalentStudioPerson: jest.fn(),
  setTalentStudioPerson: jest.fn(),
}));
jest.mock("sonner", () => ({ toast: { success: jest.fn(), error: jest.fn() } }));

const m = svc as jest.Mocked<typeof svc>;

function make() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={qc}>{children}</QueryClientProvider>
  );
  return { qc, wrapper };
}

describe("useTalentStudioAdmin", () => {
  beforeEach(() => jest.clearAllMocks());

  it("does not read unless enabled, and not without a person", () => {
    const { wrapper } = make();
    renderHook(() => useTalentStudioState(false), { wrapper });
    renderHook(() => useTalentStudioPerson("u1", false), { wrapper });
    renderHook(() => useTalentStudioPerson(null, true), { wrapper });
    expect(m.getTalentStudioState).not.toHaveBeenCalled();
    expect(m.getTalentStudioPerson).not.toHaveBeenCalled();
  });

  it("surfaces a failed read as an error, never as data", async () => {
    m.getTalentStudioState.mockRejectedValueOnce(new Error("boom"));
    const { wrapper } = make();
    const { result } = renderHook(() => useTalentStudioState(true), { wrapper });
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.data).toBeUndefined();
  });

  it("a role change writes the server's view into the cache and says what happened", async () => {
    const { qc, wrapper } = make();
    const viewAfter = { roles: [{ role: "manager", enabled: true }] } as never;
    m.setTalentStudioRole.mockResolvedValueOnce({ changed: true, role: "manager", enabled: true, view: viewAfter });
    const { result } = renderHook(() => useSetTalentStudioRole(), { wrapper });
    await act(async () => {
      await result.current.mutateAsync({ role: "manager", enabled: true });
    });
    expect(m.setTalentStudioRole).toHaveBeenCalledWith("manager", true);
    expect(qc.getQueryData(["super-admin", "talent-studio", "state"])).toBe(viewAfter);
    expect(toast.success).toHaveBeenCalledWith("Talent Studio turned on for manager.");
  });

  it("a no-op role change says it was already so", async () => {
    const { wrapper } = make();
    m.setTalentStudioRole.mockResolvedValueOnce({ changed: false, role: "manager", enabled: false, view: {} as never });
    const { result } = renderHook(() => useSetTalentStudioRole(), { wrapper });
    await act(async () => {
      await result.current.mutateAsync({ role: "manager", enabled: false });
    });
    expect(toast.success).toHaveBeenCalledWith("Talent Studio was already off for manager.");
  });

  it("a failed role change shows the error and re-reads the state", async () => {
    const { qc, wrapper } = make();
    const spy = jest.spyOn(qc, "invalidateQueries");
    m.setTalentStudioRole.mockRejectedValueOnce(new Error("503"));
    const { result } = renderHook(() => useSetTalentStudioRole(), { wrapper });
    await act(async () => {
      await result.current.mutateAsync({ role: "manager", enabled: true }).catch(() => undefined);
    });
    expect(toast.error).toHaveBeenCalled();
    expect(spy).toHaveBeenCalledWith({ queryKey: ["super-admin", "talent-studio", "state"] });
  });

  it("a person change updates their view and refreshes the card and the entitlements history", async () => {
    const { qc, wrapper } = make();
    const spy = jest.spyOn(qc, "invalidateQueries");
    const viewAfter = { override: "off" } as never;
    m.setTalentStudioPerson.mockResolvedValueOnce({ changed: true, state: "off", view: viewAfter });
    const { result } = renderHook(() => useSetTalentStudioPerson(), { wrapper });
    await act(async () => {
      await result.current.mutateAsync({ userId: "u1", state: "off" });
    });
    expect(m.setTalentStudioPerson).toHaveBeenCalledWith("u1", "off");
    expect(qc.getQueryData(["super-admin", "talent-studio", "person", "u1"])).toBe(viewAfter);
    expect(spy).toHaveBeenCalledWith({ queryKey: ["super-admin", "talent-studio", "state"] });
    expect(spy).toHaveBeenCalledWith({ queryKey: ["super-admin", "vertical-entitlements"] });
  });

  it("a failed person change shows the error and re-reads that person", async () => {
    const { qc, wrapper } = make();
    const spy = jest.spyOn(qc, "invalidateQueries");
    m.setTalentStudioPerson.mockRejectedValueOnce(new Error("503"));
    const { result } = renderHook(() => useSetTalentStudioPerson(), { wrapper });
    await act(async () => {
      await result.current.mutateAsync({ userId: "u1", state: "on" }).catch(() => undefined);
    });
    expect(toast.error).toHaveBeenCalled();
    expect(spy).toHaveBeenCalledWith({ queryKey: ["super-admin", "talent-studio", "person", "u1"] });
  });
});
