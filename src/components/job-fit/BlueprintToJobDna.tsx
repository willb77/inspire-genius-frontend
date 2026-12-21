import { useState } from "react"
import { useNavigate } from "react-router-dom"
import { useTranslation } from "react-i18next"
import { ArrowRight, CheckCircle2, Loader2, ScanSearch, Sparkles } from "lucide-react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { ROLES, ROUTES } from "@/constants/routes"
import { useAuth } from "@/context/useAuth"
import { KCE_MAX_CONTEXT } from "@/services/knowledge-continuity/llmGuards"
import { kceErrorDetail, kceErrorStatus } from "@/services/knowledge-continuity/authz"
import { useDraftBenchmark } from "@/hooks/job-blueprint/useDraftBenchmark"
import { useQueryClient } from "@tanstack/react-query"
import { ReviewStep } from "@/components/job-blueprint/job-dna/JobDnaDraftFlow"
import { isRankThenRate } from "@/lib/job-blueprint/isRankThenRate"
import type { DraftBenchmarkResponse } from "@/types/job-blueprint"

/**
 * Publish a role blueprinted in Job Fit as an ACTIVE Job DNA blueprint, so
 * `/v1/blueprint/fit/matches` can rank it. It is the same path the Role
 * Blueprint Match authoring page uses — draft-benchmark (22 dimensions) → the
 * reviewer confirms every rate → create (as a draft) → finalize — and it reuses
 * that page's review step rather than forking it.
 *
 * The org guard: the browser has no reliable signal for the caller's
 * organisation, and the server silently saves a no-org author's blueprint as a
 * GLOBAL row. So nothing is guessed here. The blueprint is created as a draft,
 * the create response's `orgId` is read, and the role is finalized only when it
 * is non-empty. Otherwise we stop and say so; the unpublished draft is left
 * (only an active row is ranked, so it cannot reach anyone's My fit).
 */

export type BlueprintToJobDnaProps = {
  roleTitle: string
  /** Knowledge-area names from the saved tree, used as drafting context. */
  knowledgeAreas: string[]
  /** The tree's archetype, passed to the drafter as the role shape. */
  archetype: string
  /** The reviewer declined to publish; the page shows its normal done step. */
  onSkip: () => void
}

type Phase =
  | { step: "intro" }
  | { step: "review"; draft: DraftBenchmarkResponse }
  | { step: "no-org"; id: string }
  | { step: "published"; id: string }

function buildContext(areas: string[]): string | undefined {
  if (areas.length === 0) return undefined
  const text = `Role knowledge areas (from the saved blueprint):\n- ${areas.join("\n- ")}`
  return text.slice(0, KCE_MAX_CONTEXT)
}

export function BlueprintToJobDna({ roleTitle, knowledgeAreas, archetype, onSkip }: BlueprintToJobDnaProps) {
  const { t } = useTranslation("jobFitPages")
  const navigate = useNavigate()
  const { hasRole } = useAuth()
  const draft = useDraftBenchmark()
  const queryClient = useQueryClient()
  const [phase, setPhase] = useState<Phase>({ step: "intro" })
  const [error, setError] = useState<string | null>(null)

  // A 403 (wrong role / no entitlement) and a 503 (org lookup failed, nothing
  // saved) carry a message the person needs; show the server's own words.
  const messageFor = (err: unknown, fallback: string): string => {
    const status = kceErrorStatus(err)
    const detail = kceErrorDetail(err)
    return (status === 403 || status === 503) && detail ? detail : fallback
  }

  const startDraft = async () => {
    setError(null)
    try {
      const result = await draft.mutateAsync({
        role_title: roleTitle,
        context: buildContext(knowledgeAreas),
        archetype: archetype || "auto",
      })
      // Publishing needs the per-rate confirmation, which only Rank-then-Rate
      // drafts have. Anything else is not published and nothing is created.
      if (!isRankThenRate(result)) {
        setError(t("blueprintToJobDna.draftFailed", "Couldn't draft the benchmark. Please try again."))
        return
      }
      setPhase({ step: "review", draft: result })
    } catch (err) {
      setError(
        messageFor(
          err,
          t("blueprintToJobDna.draftFailed", "Couldn't draft the benchmark. Please try again."),
        ),
      )
    }
  }

  if (phase.step === "review") {
    return (
      <div className="space-y-3">
        {error && (
          <p role="alert" className="rounded-lg border border-destructive/40 p-3 text-sm text-destructive">
            {error}
          </p>
        )}
        <ReviewStep
          draft={phase.draft}
          onStartOver={() => {
            setError(null)
            setPhase({ step: "intro" })
          }}
          onSaved={(_title, id) => {
            // The My fit list is cached for minutes; make the new role show now.
            // Publish path only — the authoring page's finalize is untouched.
            queryClient.invalidateQueries({ queryKey: ["job-fit", "matches"] })
            queryClient.invalidateQueries({ queryKey: ["job-fit", "detail"] })
            setPhase({ step: "published", id })
          }}
          publish={{
            onNoOrg: (created) => setPhase({ step: "no-org", id: created.id }),
            onError: (err) =>
              setError(
                messageFor(
                  err,
                  t("blueprintToJobDna.saveFailed", "Couldn't publish this role. Please try again."),
                ),
              ),
          }}
        />
      </div>
    )
  }

  if (phase.step === "no-org") {
    return (
      <Card>
        <CardContent className="space-y-4 py-8 text-center">
          <p role="alert" className="mx-auto max-w-md text-sm">
            {hasRole(ROLES.SUPER_ADMIN)
              ? t(
                  "blueprintToJobDna.noOrgSuperAdmin",
                  "Super-admin accounts save roles without an organisation, so this role can't be published to My fit from here. The unpublished draft was kept. Use an account that belongs to an organisation, or ask a platform administrator to publish it as a global role.",
                )
              : t(
                  "blueprintToJobDna.noOrg",
                  "Your account has no organisation, so this role can't be published. The unpublished draft was kept and is not ranked in My fit.",
                )}
          </p>
          <Button type="button" variant="outline" onClick={onSkip}>
            {t("blueprintToJobDna.continue", "Continue")}
          </Button>
        </CardContent>
      </Card>
    )
  }

  if (phase.step === "published") {
    return (
      <Card>
        <CardContent className="space-y-6 py-8 text-center">
          <div className="flex flex-col items-center gap-2">
            <CheckCircle2 className="h-12 w-12 text-[#0D9488]" />
            <h2 className="text-xl font-semibold">
              {t("blueprintToJobDna.publishedTitle", { defaultValue: "Published “{{title}}”", title: roleTitle })}
            </h2>
            <p className="max-w-md text-sm text-muted-foreground">
              {t(
                "blueprintToJobDna.publishedBody",
                "This role now has a reviewed benchmark and is ranked in My fit.",
              )}
            </p>
          </div>
          <Button type="button" onClick={() => navigate(ROUTES.JOB_FIT.detail(phase.id))}>
            <ScanSearch className="mr-2 h-4 w-4" />
            {t("blueprintStudio.seeMyFit", "See my fit")}
            <ArrowRight className="ml-2 h-4 w-4" />
          </Button>
        </CardContent>
      </Card>
    )
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Sparkles className="h-5 w-5 text-[#0D9488]" />
          {t("blueprintToJobDna.title", "Publish this role to Role Blueprint Match")}
        </CardTitle>
        <CardDescription>
          {t(
            "blueprintToJobDna.intro",
            "Your knowledge areas are saved. To see how you fit this role, draft its 22 benchmark dimensions, review and confirm every rate, then publish it.",
          )}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {error && (
          <p role="alert" className="rounded-lg border border-destructive/40 p-3 text-sm text-destructive">
            {error}
          </p>
        )}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Button type="button" variant="ghost" onClick={onSkip} disabled={draft.isPending}>
            {t("blueprintToJobDna.notNow", "Not now")}
          </Button>
          <Button type="button" onClick={startDraft} disabled={draft.isPending}>
            {draft.isPending ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                {t("blueprintToJobDna.drafting", "Drafting the 22 dimensions…")}
              </>
            ) : (
              <>
                <Sparkles className="mr-2 h-4 w-4" />
                {t("blueprintToJobDna.draftButton", "Draft the benchmark")}
              </>
            )}
          </Button>
        </div>
      </CardContent>
    </Card>
  )
}
