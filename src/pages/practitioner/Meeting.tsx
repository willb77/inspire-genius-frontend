import { useEffect, useState } from "react"
import { useTranslation } from "react-i18next"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { toast } from "sonner"
import { Video, ExternalLink, ShieldCheck } from "lucide-react"
import PractitionerLayout from "@/layouts/PractitionerLayout"
import DataCard from "@/components/dashboard/DataCard"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { useMeetingRoom, useSaveMeetingRoom } from "@/hooks/practitioner/useCoachClient"
import { apiErrorMessage } from "@/lib/apiErrorMessage"
import {
  safeZoomHref,
  zoomLinkFormSchema,
  type ZoomLinkFormInput,
  type ZoomLinkFormOutput,
} from "@/lib/practitioner/zoomLink"

/**
 * Practitioner Meeting (PW-MEET-2). The video meeting itself is Zoom: the
 * practitioner saves their own personal-room link once; it pre-fills the
 * Schedule form and is stamped on the sessions they book. Nothing here sends
 * email, and IG hosts no media. The server (coach/zoom_link.py) is the
 * authority on what a valid link is; this form only catches a typo early.
 */
export default function PractitionerMeeting() {
  const { t } = useTranslation("practitionerPages")
  const room = useMeetingRoom()
  const save = useSaveMeetingRoom()
  const [editing, setEditing] = useState(false)

  const saved = room.data?.link ?? null
  const href = safeZoomHref(saved)

  const form = useForm<ZoomLinkFormInput, unknown, ZoomLinkFormOutput>({
    resolver: zodResolver(zoomLinkFormSchema),
    defaultValues: { link: "" },
  })

  useEffect(() => {
    form.reset({ link: saved ?? "" })
  }, [saved, form])

  const onSubmit = form.handleSubmit((values) => {
    save.mutate(values.link, {
      onSuccess: (r) => {
        setEditing(false)
        toast.success(
          r.link
            ? t("meeting.zoom.saved", { defaultValue: "Zoom room saved." })
            : t("meeting.zoom.cleared", { defaultValue: "Zoom room removed." }),
        )
      },
      onError: (err) =>
        toast.error(
          apiErrorMessage(err, t("meeting.zoom.saveFailed", { defaultValue: "Could not save the Zoom link. Please try again." })),
        ),
    })
  })

  const showForm = editing || (!room.isLoading && !href)
  const fieldError = form.formState.errors.link
    ? t("meeting.zoom.invalid", {
        defaultValue: "Enter an https:// link on zoom.us or zoomgov.com, for example https://us02web.zoom.us/j/1234567890.",
      })
    : null

  return (
    <PractitionerLayout>
      <h1 className="text-xl font-bold text-[#111827] mb-1">{t("meeting.title", { defaultValue: "Meeting" })}</h1>
      <p className="text-[13px] text-[#6b7280] mb-1">
        {t("meeting.zoomSubtitle", { defaultValue: "Meet your clients in your own Zoom room." })}
      </p>

      <DataCard title={t("meeting.zoom.title", { defaultValue: "Your Zoom room" })}>
        <div className="flex items-start gap-3">
          <div className="w-12 h-12 rounded-[10px] bg-[#EEF1FF] flex items-center justify-center shrink-0">
            <Video className="w-[22px] h-[22px] text-[#3B5BFF]" />
          </div>
          <div className="min-w-0">
            <p className="text-[14px] font-medium text-[#111827]">
              {t("meeting.zoom.headline", { defaultValue: "Use the Zoom room you already have." })}
            </p>
            <p className="text-[13px] text-[#6b7280] mt-1">
              {t("meeting.zoom.body", {
                defaultValue: "Save your personal Zoom link once. It is filled in when you schedule sessions, and each upcoming session shows a Join link. InspiresGenius does not host the video call and does not email the link to clients.",
              })}
            </p>
          </div>
        </div>

        {room.isLoading ? null : room.isError ? (
          <p role="alert" className="mt-4 text-[13px] text-red-600">
            {t("meeting.zoom.loadFailed", { defaultValue: "Could not load your Zoom room." })}
          </p>
        ) : null}

        {href && !editing ? (
          <div className="mt-5 flex flex-col items-start gap-3">
            <p className="text-[13px] text-[#111827] break-all">{href}</p>
            <div className="flex gap-2 flex-wrap">
              <Button asChild className="bg-[#3B5BFF] hover:bg-[#2A47CC] text-white">
                <a href={href} target="_blank" rel="noopener noreferrer">
                  <ExternalLink className="w-4 h-4" />
                  {t("meeting.zoom.open", { defaultValue: "Open my Zoom room" })}
                </a>
              </Button>
              <Button type="button" variant="outline" onClick={() => setEditing(true)}>
                {t("meeting.zoom.edit", { defaultValue: "Edit link" })}
              </Button>
            </div>
          </div>
        ) : null}

        {showForm ? (
          <form onSubmit={onSubmit} noValidate className="mt-5 space-y-2">
            <Label htmlFor="zoom-room-link" className="text-[#111827]">
              {t("meeting.zoom.label", { defaultValue: "Zoom link" })}
            </Label>
            <Input
              id="zoom-room-link"
              type="url"
              inputMode="url"
              autoComplete="off"
              placeholder="https://us02web.zoom.us/j/1234567890"
              aria-invalid={fieldError ? true : undefined}
              {...form.register("link")}
            />
            {fieldError ? (
              <p role="alert" className="text-[12px] text-red-600">
                {fieldError}
              </p>
            ) : null}
            <div className="flex gap-2">
              <Button type="submit" disabled={save.isPending} className="bg-[#3B5BFF] hover:bg-[#2A47CC] text-white">
                {save.isPending
                  ? t("meeting.zoom.saving", { defaultValue: "Saving…" })
                  : t("meeting.zoom.save", { defaultValue: "Save Zoom link" })}
              </Button>
              {editing ? (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    form.reset({ link: saved ?? "" })
                    setEditing(false)
                  }}
                >
                  {t("meeting.zoom.cancel", { defaultValue: "Cancel" })}
                </Button>
              ) : null}
            </div>
            {editing ? (
              <p className="text-[12px] text-[#6b7280]">
                {t("meeting.zoom.clearHint", { defaultValue: "Leave it blank and save to remove your link." })}
              </p>
            ) : null}
          </form>
        ) : null}

        <p className="mt-5 flex items-start gap-2 text-[12px] text-[#6b7280]">
          <ShieldCheck className="w-4 h-4 shrink-0 text-[#6b7280]" aria-hidden />
          {t("meeting.zoom.waitingRoom", {
            defaultValue: "A personal room is shared by every client. Keep the waiting room turned on in Zoom so a client who arrives early cannot join another client's session.",
          })}
        </p>
      </DataCard>
    </PractitionerLayout>
  )
}
