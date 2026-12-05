/**
 * @jest-environment jsdom
 *
 * HOME-4: `MeridianExportMenu variant="self"` — the user Home tile exporting
 * the signed-in person's own conversation. The TDS default is pinned by
 * `MeridianExportMenu.test.tsx` (unchanged); this file adds the self variant
 * and one more guard on the default: its payload carries no new keys.
 */
import { fireEvent, render, screen, waitFor } from "@testing-library/react"

jest.mock("@/components/ui/dropdown-menu", () => ({
  DropdownMenu: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  DropdownMenuTrigger: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  DropdownMenuContent: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  DropdownMenuLabel: ({ children, ...rest }: { children: React.ReactNode; "data-testid"?: string }) => (
    <div data-testid={rest["data-testid"]}>{children}</div>
  ),
  DropdownMenuSeparator: () => <hr />,
  DropdownMenuItem: ({
    children,
    onSelect,
    ...rest
  }: {
    children: React.ReactNode
    onSelect?: () => void
    "data-testid"?: string
  }) => (
    <div role="menuitem" data-testid={rest["data-testid"]} onClick={() => onSelect?.()}>
      {children}
    </div>
  ),
}))

jest.mock("sonner", () => ({ toast: { success: jest.fn(), error: jest.fn() } }))

const mockWord = jest.fn()
const mockPdf = jest.fn()
const mockExcel = jest.fn()
const mockPrint = jest.fn()
const mockEmail = jest.fn()
const mockDevNotice = jest.fn((name: string) => `Contains ${name}'s development information — share only with people entitled to see it.`)
jest.mock("@/lib/exportDevelopmentChat", () => ({
  developmentNotice: (name: string) => mockDevNotice(name),
  developmentChatFileStem: (p: { variant?: string }) =>
    p.variant === "self" ? "Meridian_Chat_ada-l_2026-12-04" : "Meridian_Development_ada-l_2026-12-04",
  exportDevelopmentChatWord: (p: unknown) => mockWord(p),
  exportDevelopmentChatPdf: (p: unknown) => mockPdf(p),
  exportDevelopmentChatExcel: (p: unknown) => mockExcel(p),
  printDevelopmentChat: (p: unknown) => mockPrint(p),
  emailDevelopmentChat: (p: unknown) => mockEmail(p),
}))

import { MeridianExportMenu } from "../MeridianExportMenu"

const TURNS = [
  { role: "user" as const, content: "Q" },
  { role: "assistant" as const, content: "A" },
]

beforeEach(() => {
  jest.clearAllMocks()
})

describe("variant=self", () => {
  function renderSelf() {
    return render(<MeridianExportMenu variant="self" memberName="Ada L" managerName="Ada L" turns={TURNS} />)
  }

  it("shows the self notice, never the member-data notice", () => {
    renderSelf()
    const notice = screen.getByTestId("meridian-export-notice")
    expect(notice).toHaveTextContent("Your own Meridian conversation.")
    expect(notice.textContent).not.toMatch(/development information/)
    expect(mockDevNotice).not.toHaveBeenCalled()
  })

  it.each([
    ["meridian-export-word", mockWord],
    ["meridian-export-pdf", mockPdf],
    ["meridian-export-excel", mockExcel],
    ["meridian-export-print", mockPrint],
    ["meridian-export-email", mockEmail],
  ])("%s exports a self payload with translated self labels", async (testId, fn) => {
    renderSelf()
    fireEvent.click(screen.getByTestId(testId))
    await waitFor(() => expect(fn).toHaveBeenCalledTimes(1))
    const p = fn.mock.calls[0][0] as {
      variant?: string
      memberName: string
      turns: unknown
      selfLabels?: Record<string, string>
    }
    expect(p.variant).toBe("self")
    expect(p.memberName).toBe("Ada L")
    expect(p.turns).toEqual(TURNS)
    expect(p.selfLabels).toBeDefined()
    const labels = p.selfLabels as Record<string, string>
    expect(labels.notice).toMatch(/^Your own Meridian conversation\./)
    expect(labels.mailSubject).toBe("My Meridian conversation")
    // Interpolated by the menu: the file name and the message count are real.
    expect(labels.mailAttach).toContain("Meridian_Chat_ada-l_2026-12-04.docx")
    expect(labels.mailSummary).toContain("(2 messages)")
    const all = Object.values(labels).join(" | ")
    expect(all).not.toMatch(/Manager|Member|development information|Development_/)
  })

  it("disables the trigger when the conversation is empty", () => {
    render(<MeridianExportMenu variant="self" memberName="Ada L" managerName="Ada L" turns={[]} />)
    expect(screen.getByTestId("meridian-export-trigger")).toBeDisabled()
  })
})

describe("default (TDS) payload", () => {
  it("carries exactly the four keys it always had — no variant, no labels", async () => {
    render(<MeridianExportMenu memberName="Ben B" managerName="Dana" turns={TURNS} />)
    fireEvent.click(screen.getByTestId("meridian-export-word"))
    await waitFor(() => expect(mockWord).toHaveBeenCalledTimes(1))
    expect(Object.keys(mockWord.mock.calls[0][0] as object).sort()).toEqual(
      ["generatedAt", "managerName", "memberName", "turns"],
    )
    expect(mockDevNotice).toHaveBeenCalledWith("Ben B")
  })
})
