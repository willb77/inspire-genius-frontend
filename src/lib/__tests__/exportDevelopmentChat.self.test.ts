/**
 * @jest-environment jsdom
 *
 * HOME-4: the SELF variant of the Meridian conversation export — the signed-in
 * person exporting their own conversation from the user Home tile. Every
 * artefact is read back, because what matters is what they open: it must not
 * say it is a manager's record of a member ("Manager", "{name}'s development
 * information", `Meridian_Development_…`). The default (TDS) output is pinned
 * by `exportDevelopmentChat.test.ts`, which this change leaves untouched.
 */
import JSZip from "jszip"
import * as XLSX from "xlsx"
import {
  buildDevelopmentChatHtml,
  buildDevelopmentChatMailto,
  developmentChatFileStem,
  emailDevelopmentChat,
  exportDevelopmentChatExcel,
  exportDevelopmentChatPdf,
  exportDevelopmentChatWord,
  printDevelopmentChat,
  type DevelopmentChatExportPayload,
  type SelfChatExportLabels,
} from "@/lib/exportDevelopmentChat"

const saved: { name: string; blob: Blob }[] = []
jest.mock("@/lib/exportTranscript", () => ({
  downloadBlob: (name: string, blob: Blob) => saved.push({ name, blob }),
}))

const mockRenderPdf = jest.fn((html: string) => Promise.resolve(new Blob([`%PDF ${html.length}`], { type: "application/pdf" })))
jest.mock("@/lib/exportTranscript/renderPdf", () => ({
  renderHtmlToPdf: (html: string) => mockRenderPdf(html),
}))

const mockPrintHtml = jest.fn()
jest.mock("@/lib/exportTranscript/printTurn", () => ({
  printHtml: (html: string) => mockPrintHtml(html),
}))

const LABELS: SelfChatExportLabels = {
  notice: "Your own Meridian conversation. It may include details from your profile, so share it only with people you choose.",
  title: "Meridian conversation",
  nameField: "Name",
  exportedField: "Exported",
  messagesField: "Messages",
  you: "You",
  summarySheet: "Summary",
  conversationSheet: "Conversation",
  fieldHeader: "Field",
  valueHeader: "Value",
  speakerHeader: "Speaker",
  messageHeader: "Message",
  mailSubject: "My Meridian conversation",
  mailSummary: "A Meridian conversation, exported then (2 messages).",
  mailAttach: "The conversation has been downloaded as Meridian_Chat_ada-l_2026-12-04.docx. Please attach it to this email before sending.",
}

function payload(over: Partial<DevelopmentChatExportPayload> = {}): DevelopmentChatExportPayload {
  return {
    memberName: "Ada L",
    managerName: "Ada L",
    generatedAt: new Date("2026-12-04T05:00:00Z"),
    turns: [
      { role: "user", content: "How do I prepare for Monday?" },
      { role: "assistant", content: "## Start with\n- Your **top** goal" },
    ],
    variant: "self",
    selfLabels: LABELS,
    ...over,
  }
}

/** What a self export must never say. */
function assertNotADevelopmentRecord(text: string): void {
  expect(text).not.toMatch(/Manager/)
  expect(text).not.toMatch(/Member/)
  expect(text).not.toMatch(/'s development information/)
  expect(text).not.toMatch(/Development_/)
  expect(text).not.toMatch(/development conversation/i)
}

function blobToArrayBuffer(blob: Blob): Promise<ArrayBuffer> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result as ArrayBuffer)
    reader.onerror = () => reject(reader.error)
    reader.readAsArrayBuffer(blob)
  })
}

beforeEach(() => {
  saved.length = 0
  mockRenderPdf.mockClear()
  mockPrintHtml.mockClear()
})

describe("self variant: file name", () => {
  it("is Meridian_Chat_<name>_<date>, never Development_", () => {
    expect(developmentChatFileStem(payload())).toBe("Meridian_Chat_ada-l_2026-12-04")
    expect(developmentChatFileStem(payload({ memberName: "" }))).toBe("Meridian_Chat_me_2026-12-04")
  })

  it("falls back to the development stem when variant is self but no labels are given", () => {
    // The labels are what make it a self export; without them nothing changes.
    expect(developmentChatFileStem(payload({ selfLabels: undefined }))).toBe("Meridian_Development_ada-l_2026-12-04")
  })
})

describe("self variant: HTML (PDF, print)", () => {
  it("is headed by the self notice and names the person, not a manager", () => {
    const html = buildDevelopmentChatHtml(payload())
    expect(html.indexOf(LABELS.notice)).toBeGreaterThan(-1)
    expect(html.indexOf(LABELS.notice)).toBeLessThan(html.indexOf("<h1>"))
    expect(html).toContain("<th")
    expect(html).toContain(">Name<")
    expect(html).toContain(">Ada L<")
    expect(html).toContain("How do I prepare for Monday?")
    expect(html).toContain("Your <b>top</b> goal")
    assertNotADevelopmentRecord(html)
  })

  it("labels a nameless person's turns with the 'you' label", () => {
    const html = buildDevelopmentChatHtml(payload({ memberName: " " }))
    expect(html).toContain(">You<")
    assertNotADevelopmentRecord(html)
  })

  it("escapes labels as well as names", () => {
    const html = buildDevelopmentChatHtml(payload({ selfLabels: { ...LABELS, title: "<img src=x>" } }))
    expect(html).not.toContain("<img src=x>")
    expect(html).toContain("&lt;img src=x&gt;")
  })

  it("PDF downloads Meridian_Chat_….pdf", async () => {
    await exportDevelopmentChatPdf(payload())
    expect(mockRenderPdf).toHaveBeenCalledWith(expect.stringContaining(LABELS.notice))
    expect(saved.map((s) => s.name)).toEqual(["Meridian_Chat_ada-l_2026-12-04.pdf"])
  })

  it("print sends the self transcript", () => {
    printDevelopmentChat(payload())
    const html = mockPrintHtml.mock.calls[0][0] as string
    expect(html).toContain(LABELS.notice)
    assertNotADevelopmentRecord(html)
  })
})

describe("self variant: Word", () => {
  it("writes Meridian_Chat_….docx headed by the self notice", async () => {
    await exportDevelopmentChatWord(payload())
    expect(saved[0].name).toBe("Meridian_Chat_ada-l_2026-12-04.docx")
    const zip = await JSZip.loadAsync(await blobToArrayBuffer(saved[0].blob))
    const xml = await zip.file("word/document.xml")!.async("string")
    const text = xml.replace(/<[^>]+>/g, "")
    expect(text.indexOf(LABELS.notice)).toBe(0)
    expect(text).toContain("Ada L")
    expect(text).toContain("How do I prepare for Monday?")
    assertNotADevelopmentRecord(text)
  })
})

describe("self variant: Excel", () => {
  it("uses the self labels for sheets, headers and rows", async () => {
    await exportDevelopmentChatExcel(payload())
    expect(saved[0].name).toBe("Meridian_Chat_ada-l_2026-12-04.xlsx")
    const wb = XLSX.read(new Uint8Array(await blobToArrayBuffer(saved[0].blob)), { type: "array" })
    expect(wb.SheetNames).toEqual(["Summary", "Conversation"])
    const summary = XLSX.utils.sheet_to_json<string[]>(wb.Sheets.Summary, { header: 1 })
    expect(summary[0][0]).toBe(LABELS.notice)
    expect(summary.map((r) => r[0])).not.toContain("Manager")
    expect(summary.map((r) => r[0])).not.toContain("Member")
    const conv = XLSX.utils.sheet_to_json<(string | number)[]>(wb.Sheets.Conversation, { header: 1 })
    expect(conv[0][0]).toBe(LABELS.notice)
    expect(conv[2]).toEqual([1, "Ada L", "How do I prepare for Monday?"])
    assertNotADevelopmentRecord(JSON.stringify([summary, conv]))
  })

  it("keeps translated sheet names within Excel's 31-character limit", async () => {
    await exportDevelopmentChatExcel(payload({ selfLabels: { ...LABELS, summarySheet: "S".repeat(40), conversationSheet: "C".repeat(40) } }))
    const wb = XLSX.read(new Uint8Array(await blobToArrayBuffer(saved[0].blob)), { type: "array" })
    expect(wb.SheetNames).toEqual(["S".repeat(31), "C".repeat(31)])
  })
})

describe("self variant: Email", () => {
  it("is a mailto draft with the self wording and no conversation body", () => {
    const url = buildDevelopmentChatMailto(payload())
    expect(url.startsWith("mailto:?subject=")).toBe(true)
    const decoded = decodeURIComponent(url)
    expect(decoded).toContain("My Meridian conversation")
    expect(decoded).toContain(LABELS.notice)
    expect(decoded).toContain("Meridian_Chat_ada-l_2026-12-04.docx")
    expect(decoded).not.toContain("How do I prepare for Monday?")
    assertNotADevelopmentRecord(decoded)
  })

  it("downloads the self Word copy before opening the mail client", async () => {
    // jsdom cannot navigate to a mailto: URL and reports that on console.error;
    // the URL itself is asserted above through buildDevelopmentChatMailto.
    const quiet = jest.spyOn(console, "error").mockImplementation(() => {})
    try {
      await emailDevelopmentChat(payload())
      expect(saved.map((s) => s.name)).toEqual(["Meridian_Chat_ada-l_2026-12-04.docx"])
    } finally {
      quiet.mockRestore()
    }
  })
})
