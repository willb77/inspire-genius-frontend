/**
 * The "Add a goal" box tells people to use a job family's own words.
 *
 * Overall fit places a free-text goal on a job family only when the goal and
 * the family name share a whole word, on purpose, so a goal written in other
 * words is never placed. This hint is copy only; the matching rule is
 * unchanged. Pinned here:
 *  - the hint renders under the goal input, with the switch OFF and ON;
 *  - the input names it with aria-describedby, so a screen reader reads it;
 *  - every locale that carries this namespace has the key, and the English
 *    bundle matches the component's defaultValue.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { MyGoalsResponse, SummitSession } from "@/types/summit";

const mockSwitch = jest.fn();
jest.mock("@/services/switches/goalsCompactLayout.service", () => ({
  getGoalsCompactLayoutEnabled: () => mockSwitch(),
}));

jest.mock("@/services/summit/goals.service", () => ({
  getGoalSession: jest.fn(() =>
    Promise.resolve({
      version: 1,
      goals: [],
      categories: {
        history: { label: "Career History", status: "todo", answers: [], summary: "" },
        job: { label: "Current Job Situation", status: "todo", answers: [], summary: "" },
        workplace: { label: "Workplace Situation", status: "todo", answers: [], summary: "" },
        ambitions: { label: "Career Ambitions", status: "todo", answers: [], summary: "" },
        personal: { label: "Personal Goals", status: "todo", answers: [], summary: "" },
      },
    } as SummitSession),
  ),
  getMyGoals: jest.fn(() =>
    Promise.resolve({ memberId: "m1", goals: [], coverage: [] } as MyGoalsResponse),
  ),
  patchGoal: jest.fn(),
  deleteGoal: jest.fn(),
  createGoal: jest.fn(),
  publishGoal: jest.fn(),
  unpublishGoal: jest.fn(),
  setGoalVisibility: jest.fn(),
}));

jest.mock("@/context/useAuth", () => ({
  useAuth: () => ({ user: { name: "Test Person", email: "test@example.com" } }),
}));

jest.mock("@/pages/summit/components/GoalsWiringCard", () => ({
  GoalsWiringCard: () => <div data-testid="wiring-card-mounted" />,
}));

import SummitGoals from "@/pages/summit/SummitGoals";

const HINT = /use a job family's own words, such as leadership, management, sales, data or design/i;
const LOCALES = ["en", "cs", "es", "fr", "it", "pl", "pt"];
const ROOT = join(__dirname, "..", "..", "..", "..");

function renderPage() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter>
        <SummitGoals />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  localStorage.clear();
  mockSwitch.mockReset();
});

describe("Add a goal: job-family words hint", () => {
  for (const on of [false, true]) {
    it(`renders under the goal input and is linked to it (switch ${on ? "ON" : "OFF"})`, async () => {
      mockSwitch.mockResolvedValue(on);
      renderPage();
      await waitFor(() => expect(mockSwitch).toHaveBeenCalled());
      const hint = await screen.findByText(HINT);
      const input = await screen.findByLabelText(/new goal title/i);
      expect(hint.id).toBeTruthy();
      expect(input).toHaveAttribute("aria-describedby", hint.id);
    });
  }

  it("every locale with this namespace carries the key; English matches the default", () => {
    const src = readFileSync(join(ROOT, "src", "pages", "summit", "SummitGoals.tsx"), "utf8");
    const m = src.match(/goals\.familyWordsHint", \{\s*defaultValue:\s*"([^"]+)"/);
    expect(m).not.toBeNull();
    for (const lng of LOCALES) {
      const bundle = JSON.parse(
        readFileSync(join(ROOT, "public", "locales", lng, "summitPages.json"), "utf8"),
      ) as { goals: Record<string, string> };
      const text = bundle.goals.familyWordsHint;
      expect(typeof text).toBe("string");
      // The matcher reads English words, so every translation keeps them.
      for (const word of ["leadership", "management", "sales", "data", "design"]) {
        expect(text).toContain(word);
      }
      if (lng === "en") expect(text).toBe(m?.[1]);
    }
  });
});
