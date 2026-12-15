/**
 * Attach one of YOUR OWN documents to the next question about this member.
 *
 * The list is the signed-in practitioner's own document library
 * (`/v1/documents/`, the caller's documents). A chosen file rides ONE chat turn
 * as `file_ids` and is then cleared: nothing is stored on the member, and the
 * member never sees it. Selection state lives in the panel, not here.
 */
import { useTranslation } from "react-i18next"
import { Paperclip } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { useDocuments } from "@/hooks/documents/useDocuments"

export type AttachableDoc = { id: string; name: string }

export function MemberAttachDocuments({
  selectedIds,
  onToggle,
  disabled,
}: {
  selectedIds: string[]
  onToggle: (doc: AttachableDoc) => void
  disabled?: boolean
}) {
  const { t } = useTranslation("managerPages")
  const docs = useDocuments({ limit: 50, status: "ready" })
  const items = docs.data?.documents ?? []

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          size="sm"
          variant="outline"
          className="h-8 gap-1.5 px-2.5 text-xs"
          disabled={disabled}
          data-testid="member-meridian-attach"
        >
          <Paperclip className="h-3.5 w-3.5" aria-hidden="true" />
          {t("meridianDevelopmentPanel.attach", { defaultValue: "Attach" })}
          {selectedIds.length > 0 ? <span aria-hidden="true">({selectedIds.length})</span> : null}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-72 space-y-2 p-3" data-testid="member-meridian-attach-list">
        <p className="text-xs font-medium text-[#111827]">
          {t("meridianDevelopmentPanel.attachTitle", { defaultValue: "Attach your own files to your next question" })}
        </p>
        <p className="text-xs text-[#6b7280]">
          {t("meridianDevelopmentPanel.attachNote", { defaultValue: "Only you and Meridian see them, for that one question. Nothing is saved on the client." })}
        </p>
        {docs.isLoading ? (
          <p className="text-xs text-[#6b7280]">{t("meridianDevelopmentPanel.attachLoading", { defaultValue: "Loading your files…" })}</p>
        ) : docs.isError ? (
          <p role="alert" className="text-xs text-[#B91C1C]">
            {t("meridianDevelopmentPanel.attachFailed", { defaultValue: "Your files couldn’t be loaded just now. Try again shortly." })}
          </p>
        ) : items.length === 0 ? (
          <p className="text-xs text-[#6b7280]">
            {t("meridianDevelopmentPanel.attachEmpty", { defaultValue: "You have no files yet. Add some in Documents." })}
          </p>
        ) : (
          <ul className="max-h-56 space-y-1 overflow-y-auto">
            {items.map((d) => (
              <li key={d.id}>
                <label className="flex cursor-pointer items-start gap-2 text-xs text-[#374151]">
                  <Checkbox
                    checked={selectedIds.includes(d.id)}
                    onCheckedChange={() => onToggle({ id: d.id, name: d.filename })}
                    aria-label={d.filename}
                    className="mt-0.5"
                  />
                  <span className="min-w-0 truncate">{d.filename}</span>
                </label>
              </li>
            ))}
          </ul>
        )}
      </PopoverContent>
    </Popover>
  )
}

export default MemberAttachDocuments
