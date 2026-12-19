import { useRef, useState, type ChangeEvent } from "react"
import { FileUp, Gauge, Loader2, ScanSearch, Sparkles } from "lucide-react"
import { toast } from "sonner"
import { useTranslation } from "react-i18next"
import type { TFunction } from "i18next"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import {
  ACCEPTED_ROLE_FILE_TYPES,
  extractRoleText,
  RoleExtractionError,
} from "@/lib/extractRoleText"
import { useTargetExtract } from "@/hooks/job-fit/useTargetExtract"
import { isNoPrismError, useScoreTarget } from "@/hooks/job-fit/useScoreTarget"
import { useFitSharedDisplayEnabled } from "@/hooks/switches/useFitSharedDisplayEnabled"
import type { ExtractedDimension, TargetDraft } from "@/types/targets"
import { flattenTargetDraft } from "@/types/targets"
import {
  FitCard,
  FitEmptyState,
  FitError,
  FitLoading,
  FitMeter,
  FitMethodologyNote,
  FitPageHeader,
  FitPill,
  FitSectionTitle,
  FitStat,
} from "@/components/fit/primitives"
import { confidenceTone, type Tone } from "@/components/fit/fit"
import { FitResult } from "@/components/fit/FitResult"
import { FitBreakdown } from "./FitBreakdown"
import { withPrism } from "@/lib/withPrism"

/** Group definitions in a stable, human order. */
const GROUPS: { key: keyof Pick<TargetDraft, "behaviors" | "aptitudes" | "coreTraits"> }[] = [
  { key: "behaviors" },
  { key: "aptitudes" },
  { key: "coreTraits" },
]

function groupLabel(key: (typeof GROUPS)[number]["key"], t: TFunction): string {
  switch (key) {
    case "behaviors":
      return t("targetPreview.groupBehaviors", "Behavioral style")
    case "aptitudes":
      return t("targetPreview.groupAptitudes", "Aptitudes")
    default:
      return t("targetPreview.groupCoreTraits", "Core traits")
  }
}

function provenanceTone(provenance: ExtractedDimension["provenance"]): Tone {
  return provenance === "measured" ? "green" : "gray"
}

/** One drafted dimension: its target meter, provenance + confidence, evidence. */
function DimensionRow({ dim }: { dim: ExtractedDimension }) {
  const { t } = useTranslation("jobFitPages")
  return (
    <div className="border-b border-[#f1f2f4] py-3 last:border-b-0">
      <FitMeter
        value={dim.target}
        tone="teal"
        label={dim.dimensionName}
        right={`${Math.round(dim.target)}`}
      />
      <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
        <FitPill tone={provenanceTone(dim.provenance)}>
          {dim.provenance === "measured"
            ? t("targetPreview.fromJd", "From the JD")
            : t("targetPreview.imputed", "Imputed")}
        </FitPill>
        <FitPill tone={confidenceTone(dim.confidence)}>
          {t("targetPreview.confidence", {
            defaultValue: "{{pct}}% confidence",
            pct: Math.round(dim.confidence * 100),
          })}
        </FitPill>
        {dim.evidence && <span className="text-xs text-[#9ca3af]">{dim.evidence}</span>}
      </div>
    </div>
  )
}

/**
 * Job-Fit "Fit a job description" tool — the vertical's consumer of the neutral
 * target service (Decision D7, `POST /v1/targets/extract`).
 *
 * The rest of Job Fit scores you against roles that were already published as Job
 * DNAs. This fills the obvious gap: paste (or upload) ANY job description and see
 * the governed target the extractor drafts for it — per-dimension benchmark,
 * provenance (was it in the JD, or imputed?), and confidence. It is a DRAFT, and
 * the disclaimer makes that explicit: it informs, it does not decide.
 *
 * Once a target is drafted you can score your own PRISM against it
 * (`POST /v1/blueprint/fit/target`, self-scoped — your vector never leaves the
 * server). The result is the same breakdown the role detail page renders. An
 * account with no PRISM on file is told so in place, never shown a score.
 */
export default function TargetPreviewPage() {
  const { t } = useTranslation("jobFitPages")
  const [jdText, setJdText] = useState("")
  const [draft, setDraft] = useState<TargetDraft | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const extract = useTargetExtract()
  const score = useScoreTarget()
  // FIT-5b — "Total gap" and the reserved Overall fit slot (decisions 3, 4).
  // Off, loading or unreadable = FIT-5a's page exactly.
  const sharedDisplay = useFitSharedDisplayEnabled()

  const trimmed = jdText.trim()
  const canSubmit = trimmed.length > 0 && !extract.isPending

  function onSubmit() {
    if (!canSubmit) return
    extract.mutate(trimmed, {
      onSuccess: (d) => {
        // A new draft is a new target: any earlier score no longer applies to it.
        score.reset()
        setDraft(d)
      },
    })
  }

  function onScore() {
    if (!draft || score.isPending) return
    score.mutate({ draft })
  }

  async function onFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = "" // allow re-selecting the same file
    if (!file) return
    try {
      const { text } = await extractRoleText(file)
      if (!text) {
        toast.error(t("targetPreview.noText", "That file didn't contain any readable text."))
        return
      }
      setJdText(text)
    } catch (err) {
      toast.error(
        err instanceof RoleExtractionError
          ? err.message
          : t("targetPreview.readError", "Couldn't read that file. Paste the text instead."),
      )
    }
  }

  return (
    <div className="pb-10">
      <FitPageHeader
        icon={ScanSearch}
        title={t("targetPreview.title", "Fit a job description")}
        description={t(
          "targetPreview.description",
          "Paste or upload a job description and preview the behavioral target it implies — before it's ever published as a role.",
        )}
      />

      <FitCard className="mb-6">
        <FitSectionTitle
          action={
            <Button type="button" variant="outline" size="sm" onClick={() => fileRef.current?.click()}>
              <FileUp className="mr-1.5 h-4 w-4" aria-hidden />
              {t("targetPreview.uploadFile", "Upload a file")}
            </Button>
          }
        >
          {t("targetPreview.jobDescription", "Job description")}
        </FitSectionTitle>
        <input
          ref={fileRef}
          type="file"
          accept={ACCEPTED_ROLE_FILE_TYPES}
          className="hidden"
          onChange={onFile}
          aria-hidden
        />
        <Textarea
          value={jdText}
          onChange={(e) => setJdText(e.target.value)}
          placeholder={t("targetPreview.pastePlaceholder", "Paste the job description here…")}
          rows={8}
          aria-label={t("targetPreview.jobDescription", "Job description")}
        />
        <div className="mt-3 flex justify-end">
          <Button type="button" onClick={onSubmit} disabled={!canSubmit}>
            {extract.isPending ? (
              <>
                <Loader2 className="mr-1.5 h-4 w-4 animate-spin" aria-hidden />
                {t("targetPreview.drafting", "Drafting…")}
              </>
            ) : (
              <>
                <Sparkles className="mr-1.5 h-4 w-4" aria-hidden />
                {t("targetPreview.draftTarget", "Draft the target")}
              </>
            )}
          </Button>
        </div>
      </FitCard>

      {!draft && !extract.isPending && (
        <FitEmptyState>
          {t(
            "targetPreview.emptyDraft",
            "The drafted target will appear here — a blueprint score for each of the 22 dimensions, with where it came from and how confident the extractor is.",
          )}
        </FitEmptyState>
      )}

      {draft && (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-3">
            <FitStat
              icon={ScanSearch}
              label={t("targetPreview.fromJd", "From the JD")}
              value={draft.measuredCount}
              hint={t("targetPreview.measuredHint", "dimensions with direct evidence")}
              tone="green"
            />
            <FitStat
              icon={Sparkles}
              label={t("targetPreview.imputed", "Imputed")}
              value={draft.imputedCount}
              hint={t("targetPreview.imputedHint", "derived from the role shape")}
              tone="gray"
            />
            <FitStat
              icon={ScanSearch}
              label={t("targetPreview.meanConfidence", "Mean confidence")}
              value={`${Math.round(draft.meanConfidence * 100)}%`}
              hint={
                draft.provider === "anthropic"
                  ? t("targetPreview.modelDrafted", "model-drafted")
                  : t("targetPreview.keywordDrafted", "keyword-drafted")
              }
              tone={confidenceTone(draft.meanConfidence)}
            />
          </div>

          {draft.warnings.length > 0 && (
            <FitCard className="border-[rgba(245,158,11,0.4)] bg-[rgba(245,158,11,0.06)]">
              <ul className="list-inside list-disc text-sm text-[#b45309]">
                {draft.warnings.map((w, i) => (
                  <li key={i}>{w}</li>
                ))}
              </ul>
            </FitCard>
          )}

          {GROUPS.map(({ key }) => {
            const dims = draft[key]
            if (dims.length === 0) return null
            return (
              <FitCard key={key}>
                <FitSectionTitle>{groupLabel(key, t)}</FitSectionTitle>
                {dims.map((dim) => (
                  <DimensionRow key={dim.dimensionId} dim={dim} />
                ))}
              </FitCard>
            )
          })}

          {flattenTargetDraft(draft).length === 0 && (
            <FitEmptyState>
              {t("targetPreview.noDimensions", "The extractor couldn't draft any dimensions from that text.")}
            </FitEmptyState>
          )}

          <FitMethodologyNote note={draft.methodologyNote} />

          {/* FJ-1 — a keyword (non-model) draft must say so, above the score button */}
          {draft.provider !== "anthropic" && (
            <div
              role="alert"
              data-testid="keyword-draft-banner"
              className="rounded-lg border-2 border-[rgba(245,158,11,0.6)] bg-[rgba(245,158,11,0.12)] p-4 text-sm font-semibold text-[#92400e]"
            >
              {t("targetPreview.keywordDraftBanner", {
                defaultValue:
                  "Keyword draft — {{found}} of 22 dimensions found in this posting; the other {{assumed}} are assumed neutral (50). Scores for different postings will look similar.",
                found: draft.measuredCount,
                assumed: 22 - draft.measuredCount,
              })}
            </div>
          )}

          {/* Score my fit — the draft is a target; this is you against it */}
          <FitCard>
            <FitSectionTitle
              action={
                <Button type="button" onClick={onScore} disabled={score.isPending}>
                  {score.isPending ? (
                    <>
                      <Loader2 className="mr-1.5 h-4 w-4 animate-spin" aria-hidden />
                      {t("targetPreview.scoring", "Scoring…")}
                    </>
                  ) : (
                    <>
                      <Gauge className="mr-1.5 h-4 w-4" aria-hidden />
                      {t("targetPreview.scoreButton", "Score my fit against this target")}
                    </>
                  )}
                </Button>
              }
            >
              {t("targetPreview.scoreTitle", "Score my fit")}
            </FitSectionTitle>
            <p className="text-sm text-[#6b7280]">
              {withPrism(t(
                "targetPreview.scoreIntro",
                "Compare your own PRISM profile with this drafted target, dimension by dimension — the same read as a published role, so a role that isn't on the platform yet can still be sized up.",
              ))}
            </p>
          </FitCard>

          {score.isPending && <FitLoading
              label={t("targetPreview.scoringLoading", "Scoring your fit against this target…")}
            />}

          {score.isError && isNoPrismError(score.error) && (
            <FitEmptyState>
              {withPrism(t(
                "targetPreview.noPrism",
                "We can't score your fit yet — there's no PRISM assessment on file for your account. Once your PRISM report is uploaded, come back and score this target.",
              ))}
            </FitEmptyState>
          )}

          {score.isError && !isNoPrismError(score.error) && (
            <FitError>
              {t(
                "targetPreview.scoreError",
                "We couldn't score your fit against this target. Please try again shortly.",
              )}
            </FitError>
          )}

          {score.isSuccess && score.data && (
            <FitResult
              variant="target"
              data={score.data}
              breakdown={<FitBreakdown data={score.data} />}
              shared={sharedDisplay}
            />
          )}
        </div>
      )}
    </div>
  )
}
