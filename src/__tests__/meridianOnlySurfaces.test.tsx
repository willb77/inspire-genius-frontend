/**
 * @jest-environment jsdom
 *
 * Meridian is the only voice a user meets. Given a reply routed to a
 * specialist (`agent: "aura"`, `contributingAgents: ["Aura", …]`), no role but
 * the super-admin may see a specialist's name on any chat surface.
 */

/* ---- Module mocks (before imports) ---- */

jest.mock("@/components/user/chat/AssistantMarkdown", () => ({
  __esModule: true,
  default: ({ text }: { text: string }) => <div>{text}</div>,
}));
jest.mock("@/components/user/chat/MessageAttachments", () => ({ __esModule: true, default: () => null }));
jest.mock("@/components/user/chat/MessageFeedback", () => ({ __esModule: true, default: () => null }));
jest.mock("@/lib/agentApi", () => ({ agentApi: { get: jest.fn() } }));

const mockResponseObs = jest.fn();
const mockSessionObs = jest.fn();
const mockSessionResponses = jest.fn();
jest.mock("@/hooks/observability/useObservability", () => ({
  useResponseObservability: () => mockResponseObs(),
  useSessionObservability: () => mockSessionObs(),
  useSessionResponses: () => mockSessionResponses(),
  useExportResponse: () => ({ mutate: jest.fn(), isPending: false }),
  useExportSession: () => ({ mutate: jest.fn(), isPending: false }),
}));

let mockRole = "user";
jest.mock("@/context/useAuth", () => ({
  useAuth: () => ({ user: { id: "u1", email: "u@example.test", role: mockRole } }),
}));

/* ---- Imports ---- */

import { createRef, type ReactNode } from "react";
import { render, screen, fireEvent, act } from "@testing-library/react";
import { AuthContext } from "@/context/auth-context";
import type { AuthContextValue } from "@/types/auth";
import ChatWindowChatTab from "@/components/user/chat/ChatWindowChatTab";
import { MultiAgentIndicator } from "@/components/shared/MultiAgentIndicator";
import ObservabilityPanel from "@/components/observability/ObservabilityPanel";
import SessionObservabilityDrawer from "@/components/observability/SessionObservabilityDrawer";
import { OBSERVABILITY_FIELDS_BY_ROLE } from "@/types/observability";
import { canSeeAgentNames, stripAgentNames } from "@/lib/agentNames";
import type { ChatMessage } from "@/types/chat";

const NON_SUPER_ADMIN = ["user", "manager", "practitioner", "company-admin"] as const;
// No word boundaries: badges render adjacently ("High (90%)Auracoaching").
const SPECIALIST = /Aura|Nova|Echo|via aura/;

function withRole(role: string, ui: ReactNode) {
  mockRole = role;
  const value = { user: { id: "u1", email: "u@example.test", role } } as unknown as AuthContextValue;
  return render(<AuthContext.Provider value={value}>{ui}</AuthContext.Provider>);
}

const REPLY: ChatMessage = {
  id: "m1",
  kind: "text",
  sender: "assistant",
  text: "Here is what your profile says.",
  time: "09:00 AM",
  ts: 1785315600000,
  agent: "aura",
  contributingAgents: ["Aura", "Nova", "Echo"],
  synthesized: true,
};

function chatTab() {
  return (
    <ChatWindowChatTab
      renderMessages={[REPLY]}
      bottomRef={createRef<HTMLDivElement>()}
      onCopy={jest.fn()}
      onShowAudioPlayer={jest.fn()}
      genericMessages="thinking"
    />
  );
}

const RESPONSE_OBS = {
  id: "o1", message_id: "m1", conversation_id: "c1", session_id: "s1", user_id: "u1",
  agent_name: "Aura", contributing_agents: ["Aura", "Nova"], domain: "coaching",
  orchestrator: null, model_id: null, model_tier: "tier_1", provider: null,
  input_tokens: 1, output_tokens: 1, total_tokens: 2, estimated_cost_usd: 0.001,
  latency_ms: 100, ttft_ms: null, rag_enabled: false, rag_chunks_retrieved: 0,
  rag_parent_docs_used: 0, rag_retrieval_ms: null, rag_categories: null, confidence: 0.9,
  memory_accessed: false, memory_items_loaded: 0, tools_called: null, tool_count: 0,
  error_occurred: false, error_message: null, created_at: "2027-01-01T00:00:00Z",
};

beforeEach(() => {
  mockRole = "user";
  mockResponseObs.mockReturnValue({ data: RESPONSE_OBS, isLoading: false, isError: false });
  mockSessionObs.mockReturnValue({
    data: {
      id: "s", session_id: "s1", conversation_id: "c1", user_id: "u1", started_at: null,
      ended_at: null, duration_seconds: 60, message_count: 2, response_count: 1,
      agents_used: ["Aura", "Nova"], domains_used: ["coaching"], total_input_tokens: 1,
      total_output_tokens: 1, total_tokens: 2, total_cost_usd: 0.001, avg_latency_ms: 100,
      max_latency_ms: 100, avg_confidence: 0.9, error_count: 0,
    },
    isLoading: false,
    isError: false,
  });
  mockSessionResponses.mockReturnValue({ data: [RESPONSE_OBS], isLoading: false, isError: false });
});

/* ---- B. per-message "via <agent>" + CollaborationBadge ---- */

describe("B — ChatWindowChatTab", () => {
  it.each(NON_SUPER_ADMIN)("%s sees no specialist name on a routed reply", (role) => {
    const { container } = withRole(role, chatTab());
    expect(screen.getByText("Here is what your profile says.")).toBeInTheDocument();
    expect(container.textContent).not.toMatch(SPECIALIST);
    expect(screen.queryByText(/Collaborative response/)).toBeNull();
  });

  it("renders no names when there is no AuthProvider at all (fails closed)", () => {
    const { container } = render(chatTab());
    expect(container.textContent).not.toMatch(SPECIALIST);
  });

  it("super-admin still sees 'via aura' and the collaboration list", () => {
    withRole("super-admin", chatTab());
    expect(screen.getByText("via aura")).toBeInTheDocument();
    fireEvent.click(screen.getByText(/Collaborative response/));
    expect(screen.getByText(/Synthesized from Aura, Nova, Echo/)).toBeInTheDocument();
  });
});

/* ---- C. MultiAgentIndicator ---- */

describe("C — MultiAgentIndicator", () => {
  const ui = <MultiAgentIndicator contributingAgents={["Aura", "Nova"]} synthesized />;

  it.each(NON_SUPER_ADMIN)("%s gets no indicator and no names", (role) => {
    const { container } = withRole(role, ui);
    expect(container.textContent).not.toMatch(SPECIALIST);
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("super-admin still sees the names", () => {
    withRole("super-admin", ui);
    expect(screen.getByRole("status")).toHaveAttribute(
      "aria-label",
      expect.stringContaining("Aura, Nova"),
    );
  });
});

/* ---- D. ObservabilityPanel + OBSERVABILITY_FIELDS_BY_ROLE ---- */

describe("D — ObservabilityPanel", () => {
  it("no role but super-admin is allowed agent_name or contributing_agents", () => {
    for (const [role, fields] of Object.entries(OBSERVABILITY_FIELDS_BY_ROLE)) {
      if (role === "super-admin") {
        expect(fields).toBe("all");
        continue;
      }
      expect(fields).not.toContain("agent_name");
      expect(fields).not.toContain("contributing_agents");
    }
  });

  it.each(NON_SUPER_ADMIN)("%s sees no specialist name when the panel is opened", (role) => {
    const { container } = withRole(role, <ObservabilityPanel messageId="m1" />);
    const toggle = screen.queryByText("Observability");
    if (toggle) fireEvent.click(toggle);
    expect(container.textContent).not.toMatch(SPECIALIST);
  });

  it("user still sees the confidence badge (the panel is not emptied)", () => {
    withRole("user", <ObservabilityPanel messageId="m1" />);
    fireEvent.click(screen.getByText("Observability"));
    expect(screen.getByText(/High \(90%\)/)).toBeInTheDocument();
  });

  it("super-admin still sees agent_name and contributing agents", () => {
    withRole("super-admin", <ObservabilityPanel messageId="m1" />);
    fireEvent.click(screen.getByText("Observability"));
    expect(screen.getAllByText("Aura").length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText("Nova")).toBeInTheDocument();
  });
});

/* ---- E. SessionObservabilityDrawer ---- */

describe("E — SessionObservabilityDrawer", () => {
  async function open() {
    await act(async () => {
      fireEvent.click(screen.getByText("Session Info"));
    });
  }

  it.each(NON_SUPER_ADMIN)("%s sees no Agents Used list and no per-response agent", async (role) => {
    const { baseElement } = withRole(role, <SessionObservabilityDrawer sessionId="s1" />);
    await open();
    expect(screen.getByText("Response Timeline")).toBeInTheDocument();
    expect(screen.queryByText("Agents Used")).toBeNull();
    // No word boundary here: the timeline renders "#1" and the name adjacently.
    expect(baseElement.textContent).not.toMatch(/Aura|Nova/);
  });

  it("super-admin still sees Agents Used and the per-response agent", async () => {
    withRole("super-admin", <SessionObservabilityDrawer sessionId="s1" />);
    await open();
    expect(screen.getByText("Agents Used")).toBeInTheDocument();
    expect(screen.getAllByText("Aura").length).toBeGreaterThanOrEqual(2);
  });
});

/* ---- helpers ---- */

describe("lib/agentNames", () => {
  it("only super-admin may see agent names", () => {
    expect(canSeeAgentNames("super-admin")).toBe(true);
    expect(canSeeAgentNames("Super-Admin")).toBe(true);
    for (const r of [...NON_SUPER_ADMIN, "distributor", "admin", "", null, undefined]) {
      expect(canSeeAgentNames(r)).toBe(false);
    }
  });

  it("stripAgentNames removes agent and contributingAgents from text turns only", () => {
    const doc: ChatMessage = { id: "d", kind: "doc", sender: "user", docName: "x.pdf", docKind: "pdf", time: "" } as ChatMessage;
    const [text, d] = stripAgentNames([REPLY, doc]);
    expect(text).not.toHaveProperty("agent");
    expect(text).not.toHaveProperty("contributingAgents");
    expect(text).toMatchObject({ text: REPLY.kind === "text" ? REPLY.text : "" });
    expect(d).toBe(doc);
  });
});
