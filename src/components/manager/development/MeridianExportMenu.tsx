/**
 * "Export" on the TDS Meridian tile — Word, PDF, Excel, Print and Email for the
 * conversation on screen.
 *
 * Browser-only, like the workspace's Download button: the caller can already
 * see every word exported here. "Email" opens the manager's own mail client and
 * asks them to attach the downloaded file — nothing leaves through our mail
 * servers. Each artefact carries the member-data notice from
 * `lib/exportDevelopmentChat`.
 *
 * `variant="self"` (HOME-4, the user Home Meridian tile) exports the signed-in
 * person's OWN conversation: same five actions, but its own notice, file name
 * and labels. Without the prop the TDS output is unchanged.
 */
import { useState } from "react"
import { Download, Loader2 } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
  developmentChatFileStem,
  developmentNotice,
  emailDevelopmentChat,
  exportDevelopmentChatExcel,
  exportDevelopmentChatPdf,
  exportDevelopmentChatWord,
  printDevelopmentChat,
  type DevelopmentChatExportPayload,
  type DevelopmentChatTurn,
  type SelfChatExportLabels,
} from "@/lib/exportDevelopmentChat"
import { useTranslation } from "react-i18next"
import type { TFunction } from "i18next"

type ExportAction = "word" | "pdf" | "excel" | "print" | "email"

export interface MeridianExportMenuProps {
  memberName: string
  managerName: string
  turns: DevelopmentChatTurn[]
  /**
   * Absent: the Team Development Studio export (a manager's conversation about
   * a member) — unchanged. `self`: the signed-in person's own conversation
   * (user Home tile); `memberName` is their own name, and no artefact says
   * "Manager" or "{member}'s development information".
   */
  variant?: "self"
}

function selfNotice(t: TFunction): string {
  return t("meridianExportMenu.self.notice", { defaultValue: "Your own Meridian conversation. It may include details from your profile, so share it only with people you choose." })
}

/** The self variant's wording, translated, for the payload the lib renders. */
function selfLabels(t: TFunction, payload: DevelopmentChatExportPayload): SelfChatExportLabels {
  const file = `${developmentChatFileStem(payload)}.docx`
  return {
    notice: selfNotice(t),
    title: t("meridianExportMenu.self.title", { defaultValue: "Meridian conversation" }),
    nameField: t("meridianExportMenu.self.nameField", { defaultValue: "Name" }),
    exportedField: t("meridianExportMenu.self.exportedField", { defaultValue: "Exported" }),
    messagesField: t("meridianExportMenu.self.messagesField", { defaultValue: "Messages" }),
    you: t("meridianExportMenu.self.you", { defaultValue: "You" }),
    summarySheet: t("meridianExportMenu.self.summarySheet", { defaultValue: "Summary" }),
    conversationSheet: t("meridianExportMenu.self.conversationSheet", { defaultValue: "Conversation" }),
    fieldHeader: t("meridianExportMenu.self.fieldHeader", { defaultValue: "Field" }),
    valueHeader: t("meridianExportMenu.self.valueHeader", { defaultValue: "Value" }),
    speakerHeader: t("meridianExportMenu.self.speakerHeader", { defaultValue: "Speaker" }),
    messageHeader: t("meridianExportMenu.self.messageHeader", { defaultValue: "Message" }),
    mailSubject: t("meridianExportMenu.self.mailSubject", { defaultValue: "My Meridian conversation" }),
    mailSummary: t("meridianExportMenu.self.mailSummary", { defaultValue: "A Meridian conversation, exported {{when}} ({{messages}} messages).", when: payload.generatedAt.toLocaleString(), messages: payload.turns.length }),
    mailAttach: t("meridianExportMenu.self.mailAttach", { defaultValue: "The conversation has been downloaded as {{file}}. Please attach it to this email before sending.", file }),
  }
}

const SUCCESS: Partial<Record<ExportAction, string>> = {
  word: "Exported the conversation as a Word document.",
  pdf: "Exported the conversation as a PDF.",
  excel: "Exported the conversation as an Excel workbook.",
  email: "Word copy downloaded — attach it to the email that just opened.",
}

export function MeridianExportMenu({ memberName, managerName, turns, variant }: MeridianExportMenuProps) {
  const { t } = useTranslation("managerPages")
  const [busy, setBusy] = useState(false)
  const empty = turns.length === 0
  const isSelf = variant === "self"

  const run = async (action: ExportAction) => {
    // The default payload is exactly what it was before the self variant
    // existed — no extra keys — so the TDS export cannot drift.
    const base: DevelopmentChatExportPayload = { memberName, managerName, turns, generatedAt: new Date() }
    const payload: DevelopmentChatExportPayload = isSelf
      ? { ...base, variant: "self", selfLabels: selfLabels(t, { ...base, variant: "self" }) }
      : base
    setBusy(true)
    try {
      if (action === "word") await exportDevelopmentChatWord(payload)
      else if (action === "pdf") await exportDevelopmentChatPdf(payload)
      else if (action === "excel") await exportDevelopmentChatExcel(payload)
      else if (action === "print") printDevelopmentChat(payload)
      else await emailDevelopmentChat(payload)
      const message = SUCCESS[action]
      if (message) toast.success(message)
    } catch {
      toast.error(t("meridianExportMenu.couldnTExportTheConversation", { defaultValue: "Couldn't export the conversation — please try again." }))
    } finally {
      setBusy(false)
    }
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          size="sm"
          variant="outline"
          disabled={empty || busy}
          title={empty ? t("meridianExportMenu.nothingToExportYet", { defaultValue: "Nothing to export yet" }) : undefined}
          data-testid="meridian-export-trigger"
        >
          {busy ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
          ) : (
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
          )}{t("meridianExportMenu.export", { defaultValue: "Export" })}</Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64">
        <DropdownMenuLabel className="text-[11px] font-normal leading-snug text-slate-500" data-testid="meridian-export-notice">
          {isSelf ? selfNotice(t) : developmentNotice(memberName)}
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => void run("word")} data-testid="meridian-export-word">{t("meridianExportMenu.wordDocx", { defaultValue: "Word (.docx)" })}</DropdownMenuItem>
        <DropdownMenuItem onSelect={() => void run("pdf")} data-testid="meridian-export-pdf">{t("meridianExportMenu.pdf", { defaultValue: "PDF" })}</DropdownMenuItem>
        <DropdownMenuItem onSelect={() => void run("excel")} data-testid="meridian-export-excel">{t("meridianExportMenu.excelXlsx", { defaultValue: "Excel (.xlsx)" })}</DropdownMenuItem>
        <DropdownMenuItem onSelect={() => void run("print")} data-testid="meridian-export-print">{t("meridianExportMenu.print", { defaultValue: "Print" })}</DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => void run("email")} data-testid="meridian-export-email">{t("meridianExportMenu.emailOpensYourMailApp", { defaultValue: "Email (opens your mail app)" })}</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
