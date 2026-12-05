import { useCallback, useMemo, useState, type JSX } from "react"
import { useNavigate } from "react-router-dom"
import { useTranslation } from "react-i18next"
import { useQueryClient } from "@tanstack/react-query"
import type { AxiosError } from "axios"
import { AlertCircle, Check, ChevronDown, Loader2 } from "lucide-react"
import { cn } from "@/lib/utils"
import { ROUTES } from "@/constants/routes"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { useLatestPrism } from "@/hooks/documents/useLatestPrism"
import { latestPrismHasScores } from "@/lib/prism/latestPrismHasScores"
import { useMyProfile } from "@/hooks/profile/useProfile"
import { useProfileMaterial, type ProfileMaterialDoc } from "@/hooks/documents/useProfileMaterial"
import {
  useMyPrismReport,
  useMyPrismReportDownloadUrl,
} from "@/hooks/prism/usePrismReportDownload"
import {
  AddPersonalDocModal,
  type AddPersonalDocTarget,
} from "@/components/dashboard/v2/AddPersonalDocModal"
import { ReplacePrismDataDialog } from "@/components/prism/ReplacePrismDataButton"
import { BehavioralMapDialog } from "@/components/dashboard/v2/BehavioralMapDialog"
import {
  ProfileDocViewerDialog,
  type ViewableDoc,
} from "@/components/dashboard/v2/ProfileDocViewerDialog"
import {
  ProfileMaterialDialog,
  type MaterialListItem,
} from "@/components/dashboard/v2/ProfileMaterialDialog"
import { prismCaps, withPrism } from "@/lib/withPrism"

/**
 * ProfilePills — the five "Your profile" status pills (Dec 2026 Home
 * Workspace, HOME-1; IG_Home_Redesign_Plan §5).
 *
 *   Request PRISM Survey · View/Replace PRISM report · View/Replace PRISM
 *   scores · View/Replace Resume · View/Replace Bio
 *
 * Each pill calls exactly what Home's About-you panel calls today:
 *   - survey  → navigate(ROUTES.PRISM_ASSESSMENT)
 *   - report  → view: the PRISM PDF in ProfileDocViewerDialog;
 *               replace / upload: ReplacePrismDataDialog
 *   - scores  → view: BehavioralMapDialog; replace / upload: ReplacePrismDataDialog
 *   - résumé  → view: ProfileDocViewerDialog; replace / upload: AddPersonalDocModal
 *   - bio     → view: ProfileDocViewerDialog, or ProfileMaterialDialog when
 *               there are several; update / add: AddPersonalDocModal
 *
 * SELF-CONTAINED on purpose: the component owns its data hooks and every
 * dialog it opens, so a second host (the planned /my/profile page, HOME-2)
 * mounts `<ProfilePills />` and nothing else. The queries share React Query
 * keys with Home's own reads, so mounting it beside them adds no requests.
 *
 * Four states per pill, kept distinct (the 2026-08-19 lesson AboutYouPanel
 * already encodes): `loading`, `unknown` (the read FAILED — never shown as
 * "not loaded", and its action is a retry, not an upload invitation),
 * `absent` (a real "no": a 404 from latest-prism, or /me without the kind),
 * and `present` (green + check).
 */

export type ProfilePillState = "loading" | "unknown" | "absent" | "present"

type PillAction = { label: string; onClick: () => void }
/** A chevron-menu action beyond replace; `id` names its test id. */
type PillExtra = PillAction & { id: string }

type PillProps = {
  id: string
  state: ProfilePillState
  /** The main label for this state (view when present, upload/request when absent). */
  label: string
  /** The small status line under the label. */
  status: string
  onClick: () => void
  /** Present only: the chevron menu's replace action. */
  replace?: PillAction
  /**
   * Further chevron-menu actions, offered whatever the pill's settled state
   * (absent or present; never while loading or unknown). HOME-5: the bio
   * pill's "Upload additional info", which the About-you strip carried.
   */
  extras?: PillExtra[]
}

function Pill({ id, state, label, status, onClick, replace, extras = [] }: PillProps): JSX.Element {
  const present = state === "present"
  const settled = state === "present" || state === "absent"
  const menuItems: { key: string; action: PillAction }[] = [
    ...(present && replace ? [{ key: "replace", action: replace }] : []),
    ...(settled ? extras.map((action) => ({ key: action.id, action })) : []),
  ]
  const icon =
    state === "loading" ? (
      <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
    ) : state === "unknown" ? (
      <AlertCircle className="h-3.5 w-3.5" aria-hidden />
    ) : present ? (
      <Check className="h-3.5 w-3.5" aria-hidden />
    ) : null

  return (
    <div
      data-testid={`profile-pill-${id}`}
      data-state={state}
      className={cn(
        "inline-flex items-stretch overflow-hidden rounded-full border text-ig-ink",
        present
          ? "border-ig-ok bg-ig-ok/10 text-ig-ok"
          : state === "unknown"
            ? "border-dashed border-ig-line bg-ig-surface"
            : "border-ig-line bg-ig-surface",
      )}
    >
      <button
        type="button"
        onClick={onClick}
        disabled={state === "loading"}
        aria-busy={state === "loading" || undefined}
        data-testid={`profile-pill-${id}-main`}
        className={cn(
          "flex flex-col items-start px-3.5 py-1.5 text-left",
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ig-accent",
          "disabled:cursor-wait",
          present ? "hover:bg-ig-ok/15" : "hover:bg-ig-page",
        )}
      >
        <span className="inline-flex items-center gap-1.5 text-[13px] font-semibold leading-tight">
          {icon}
          {withPrism(label)}
        </span>
        <small
          data-testid={`profile-pill-${id}-status`}
          className={cn("text-[10px] leading-tight", present ? "text-ig-ok" : "text-ig-faint")}
        >
          {withPrism(status)}
        </small>
      </button>
      {menuItems.length > 0 ? (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              aria-label={prismCaps(menuItems[0].action.label)}
              title={prismCaps(menuItems[0].action.label)}
              data-testid={`profile-pill-${id}-menu`}
              className={cn(
                "flex items-center border-l px-2",
                present ? "border-ig-ok/40 hover:bg-ig-ok/15" : "border-ig-line hover:bg-ig-page",
                "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ig-accent",
              )}
            >
              <ChevronDown className="h-3.5 w-3.5" aria-hidden />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            {menuItems.map(({ key, action }) => (
              <DropdownMenuItem
                key={key}
                data-testid={`profile-pill-${id}-${key}`}
                onSelect={() => action.onClick()}
              >
                {withPrism(action.label)}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      ) : null}
    </div>
  )
}

export interface ProfilePillsProps {
  className?: string
}

export function ProfilePills({ className }: ProfilePillsProps): JSX.Element {
  const { t } = useTranslation("accountUi")
  const p = useCallback(
    (key: string, dv: string) => t(`profilePills.${key}`, { defaultValue: dv }),
    [t],
  )
  const navigate = useNavigate()
  const queryClient = useQueryClient()

  const [prismReplaceOpen, setPrismReplaceOpen] = useState(false)
  const [personalTarget, setPersonalTarget] = useState<AddPersonalDocTarget | null>(null)
  const [mapOpen, setMapOpen] = useState(false)
  const [viewDoc, setViewDoc] = useState<ViewableDoc | null>(null)
  const [bioListOpen, setBioListOpen] = useState(false)

  // ── PRISM: the same reads and the same 404 rule as HomeV2 ──────────────
  const {
    data: latestPrism,
    isLoading: prismLoading,
    isError: prismError,
    error: prismErrorObj,
    refetch: refetchPrism,
  } = useLatestPrism()
  const prismErrorStatus = (prismErrorObj as AxiosError | null)?.response?.status
  // 404 = genuinely no PRISM (a real "no"); any other failure = we do not know.
  const prismUnknown = prismError && prismErrorStatus !== 404
  const hasReport = !prismError && !!latestPrism?.file_name
  const hasScores = latestPrismHasScores(latestPrism, hasReport)

  // ── Résumé / bio: GET /me personal_docs, as AboutYouPanel ──────────────
  const {
    data: profile,
    isLoading: profileLoading,
    isError: profileError,
    refetch: refetchProfile,
  } = useMyProfile()
  const personalSet = useMemo(
    () => new Set((profile?.personal_docs ?? []).map((k) => k.toLowerCase())),
    [profile],
  )
  const hasResume = personalSet.has("resume") || personalSet.has("cv")
  const hasBio = personalSet.has("bio")

  // The "View" targets. Fetched only when there is something to find.
  const { data: myReport } = useMyPrismReport(hasReport)
  const reportDownload = useMyPrismReportDownloadUrl()
  const { data: material } = useProfileMaterial(
    ["resume", "cv", "bio", "personal"].some((k) => personalSet.has(k)),
  )
  const resumeDoc = material.find((m) => m.kind === "resume" || m.kind === "cv")
  const bioDocs = material.filter((m) => m.kind === "bio" || m.kind === "personal")

  const materialLabel = (kind: string): string =>
    kind === "personal"
      ? t("aboutYouPanel.additionalInfo", { defaultValue: "Additional info" })
      : kind === "bio"
        ? t("aboutYouPanel.bio", { defaultValue: "Bio" })
        : t("aboutYouPanel.resume", { defaultValue: "Résumé" })
  const toViewable = (m: ProfileMaterialDoc): ViewableDoc => ({
    id: m.id,
    label: materialLabel(m.kind),
    fileName: m.fileName,
    contentType: m.contentType,
  })
  const bioItems: MaterialListItem[] = bioDocs.map((m) => ({
    id: m.id,
    label: materialLabel(m.kind),
    fileName: m.fileName,
  }))

  const openReportPdf = (): void => {
    const base: ViewableDoc = {
      id: "prism-report",
      label: t("aboutYouPanel.prismReport", { defaultValue: "PRISM Report" }),
      contentType: "application/pdf",
    }
    setViewDoc({ ...base, pending: true })
    reportDownload
      .mutateAsync({ kind: "pdf" })
      .then(({ url }) => setViewDoc((cur) => (cur?.id === base.id ? { ...base, url } : cur)))
      .catch(() =>
        setViewDoc((cur) => (cur?.id === base.id ? { ...base, failed: true } : cur)),
      )
  }

  const openPrismUpload = (): void => setPrismReplaceOpen(true)
  const openResumeUpload = (): void =>
    setPersonalTarget({ name: t("aboutYouPanel.resume", { defaultValue: "Résumé" }), docKind: "resume" })
  const openBioUpload = (): void =>
    setPersonalTarget({ name: t("aboutYouPanel.bio", { defaultValue: "Bio" }), docKind: "bio" })
  // HOME-5: the About-you strip's "Upload additional info" (AboutYouPanel,
  // home variant) — the same modal, name and doc_kind, so the file is tagged
  // exactly as it was when the strip filed it.
  const openAdditionalInfoUpload = (): void =>
    setPersonalTarget({ name: "Additional Info", docKind: "personal" })
  const retryPrism = (): void => void refetchPrism()
  const retryProfile = (): void => void refetchProfile()

  const prismState: (present: boolean) => ProfilePillState = (present) =>
    prismLoading ? "loading" : prismUnknown ? "unknown" : present ? "present" : "absent"
  const profileState: (present: boolean) => ProfilePillState = (present) =>
    profileLoading ? "loading" : profileError ? "unknown" : present ? "present" : "absent"

  const checking = p("checking", "Checking…")
  const couldntCheck = p("couldntCheck", "Couldn't check — tap to retry")

  /**
   * One pill's props for its state. `view` is the present-state main action;
   * when the host has nothing openable yet (no PDF, material list not back)
   * the main action falls back to replace, so a green pill never does nothing.
   */
  const build = (
    id: string,
    state: ProfilePillState,
    o: {
      neutral: string
      absentLabel: string
      absentStatus: string
      presentStatus: string
      view?: PillAction
      replace: PillAction
      retry: () => void
      extras?: PillExtra[]
    },
  ): PillProps => {
    if (state === "loading") {
      return { id, state, label: o.neutral, status: checking, onClick: () => {} }
    }
    if (state === "unknown") {
      return { id, state, label: o.neutral, status: couldntCheck, onClick: o.retry }
    }
    if (state === "absent") {
      return { id, state, label: o.absentLabel, status: o.absentStatus, onClick: o.replace.onClick, extras: o.extras }
    }
    return o.view
      ? { id, state, label: o.view.label, status: o.presentStatus, onClick: o.view.onClick, replace: o.replace, extras: o.extras }
      : { id, state, label: o.replace.label, status: o.presentStatus, onClick: o.replace.onClick, extras: o.extras }
  }

  const surveyState = prismState(hasScores)
  const survey: PillProps = {
    id: "survey",
    state: surveyState,
    label: p("requestPrismSurvey", "Request PRISM Survey"),
    status:
      surveyState === "loading"
        ? checking
        : surveyState === "unknown"
          ? couldntCheck
          : surveyState === "present"
            ? p("surveyDone", "Survey done")
            : p("notRequested", "Not requested"),
    onClick: surveyState === "unknown" ? retryPrism : () => navigate(ROUTES.PRISM_ASSESSMENT),
  }

  const pills: PillProps[] = [
    survey,
    build("report", prismState(hasReport), {
      neutral: p("prismReport", "PRISM report"),
      absentLabel: p("uploadPrismReport", "Upload PRISM report"),
      absentStatus: p("nothingUploaded", "Nothing uploaded"),
      presentStatus: p("onFile", "On file"),
      view: myReport?.pdf_available
        ? { label: p("viewPrismReport", "View PRISM report"), onClick: openReportPdf }
        : undefined,
      replace: { label: p("replacePrismReport", "Replace PRISM report"), onClick: openPrismUpload },
      retry: retryPrism,
    }),
    build("scores", prismState(hasScores), {
      neutral: p("prismScores", "PRISM scores"),
      absentLabel: p("uploadScores", "Upload scores"),
      absentStatus: p("notLoaded", "Not loaded"),
      presentStatus: p("loaded", "Loaded"),
      view: { label: p("viewPrismScores", "View PRISM scores"), onClick: () => setMapOpen(true) },
      replace: { label: p("replacePrismScores", "Replace PRISM scores"), onClick: openPrismUpload },
      retry: retryPrism,
    }),
    build("resume", profileState(hasResume), {
      neutral: p("resume", "Resume"),
      absentLabel: p("uploadResume", "Upload Resume"),
      absentStatus: p("notLoaded", "Not loaded"),
      presentStatus: p("onFile", "On file"),
      view: resumeDoc
        ? { label: p("viewResume", "View Resume"), onClick: () => setViewDoc(toViewable(resumeDoc)) }
        : undefined,
      replace: { label: p("replaceResume", "Replace Resume"), onClick: openResumeUpload },
      retry: retryProfile,
    }),
    build("bio", profileState(hasBio), {
      neutral: p("bio", "Bio"),
      absentLabel: p("addBio", "Add Bio"),
      absentStatus: p("notAdded", "Not added"),
      presentStatus: p("onFile", "On file"),
      view:
        bioDocs.length > 0
          ? {
              label: p("viewBio", "View Bio"),
              // One document opens straight away; several are listed first.
              onClick: () =>
                bioDocs.length === 1 ? setViewDoc(toViewable(bioDocs[0])) : setBioListOpen(true),
            }
          : undefined,
      replace: { label: p("updateBio", "Update Bio"), onClick: openBioUpload },
      retry: retryProfile,
      extras: [
        { id: "additional-info", label: p("uploadAdditionalInfo", "Upload additional info"), onClick: openAdditionalInfoUpload },
      ],
    }),
  ]

  return (
    <section
      data-testid="profile-pills"
      aria-label={p("ariaLabel", "Your profile")}
      className={cn("flex flex-wrap gap-2", className)}
    >
      {pills.map((pill) => (
        <Pill key={pill.id} {...pill} />
      ))}

      <BehavioralMapDialog open={mapOpen} onOpenChange={setMapOpen} hideTrigger />
      <ProfileMaterialDialog
        open={bioListOpen}
        items={bioItems}
        onOpenChange={setBioListOpen}
        onPick={(item) => {
          const m = bioDocs.find((d) => d.id === item.id)
          setBioListOpen(false)
          if (m) setViewDoc(toViewable(m))
        }}
      />
      <ProfileDocViewerDialog
        doc={viewDoc}
        onOpenChange={(open) => {
          if (!open) setViewDoc(null)
        }}
      />
      <AddPersonalDocModal
        target={personalTarget}
        onOpenChange={(open) => {
          if (!open) setPersonalTarget(null)
        }}
        onUploaded={() => {
          // A fresh résumé / bio must show its View action without waiting
          // out the material list's cache window.
          void queryClient.invalidateQueries({ queryKey: ["profile-material"] })
        }}
      />
      <ReplacePrismDataDialog open={prismReplaceOpen} onOpenChange={setPrismReplaceOpen} />
    </section>
  )
}
