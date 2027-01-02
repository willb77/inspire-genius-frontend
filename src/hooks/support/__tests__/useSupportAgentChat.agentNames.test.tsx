/**
 * @jest-environment jsdom
 *
 * The Ask Meridian (support) transcript export names no specialist agent for
 * any role but the super-admin.
 */

let capturedOnSettled: ((job: unknown) => void) | undefined;
jest.mock("@/hooks/agents/useMeridianJob", () => ({
  useMeridianJob: (opts: { onJobSettled: (job: unknown) => void }) => {
    capturedOnSettled = opts.onJobSettled;
    return { startJob: jest.fn().mockResolvedValue({ jobId: "j" }) };
  },
}));
jest.mock("@/services/support/support.service", () => ({
  logAssistantSession: jest.fn().mockResolvedValue(undefined),
}));
const mockExportPdfs = jest.fn().mockResolvedValue([]);
jest.mock("@/lib/exportTranscript", () => ({
  exportTranscriptPdfs: (...a: unknown[]) => mockExportPdfs(...a),
  downloadBlob: jest.fn(),
}));
jest.mock("sonner", () => ({ toast: { success: jest.fn(), error: jest.fn() } }));

import type { ReactNode } from "react";
import { renderHook, act } from "@testing-library/react";
import { AuthContext } from "@/context/auth-context";
import type { AuthContextValue } from "@/types/auth";
import { useSupportAgentChat } from "../useSupportAgentChat";

function wrapperFor(role: string) {
  const value = { user: { id: "u", email: "u@example.test", role } } as unknown as AuthContextValue;
  return ({ children }: { children: ReactNode }) => (
    <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
  );
}

async function exportedMessages(role: string) {
  mockExportPdfs.mockClear();
  const { result } = renderHook(() => useSupportAgentChat(), { wrapper: wrapperFor(role) });
  await act(async () => {
    result.current.send("How do I upload a document?");
  });
  await act(async () => {
    capturedOnSettled?.({
      job_id: "j",
      session_id: "s",
      status: "complete",
      content: "Open Documents and choose Upload.",
      agent: "compass",
      metadata: { contributing_agents: ["Compass", "Sage"] },
    });
  });
  await act(async () => {
    await result.current.exportChat();
  });
  return (mockExportPdfs.mock.calls[0][0] as { messages: unknown[] }).messages;
}

describe("useSupportAgentChat export — Meridian only", () => {
  it.each(["user", "manager", "practitioner", "company-admin"])(
    "%s exports no specialist name",
    async (role) => {
      const msgs = await exportedMessages(role);
      expect(msgs.length).toBeGreaterThan(0);
      expect(JSON.stringify(msgs)).not.toMatch(/compass|sage/i);
    },
  );

  it("super-admin's export keeps the specialist", async () => {
    const msgs = await exportedMessages("super-admin");
    expect(JSON.stringify(msgs)).toMatch(/compass/);
  });
});
