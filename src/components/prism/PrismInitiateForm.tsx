import { useForm, type Resolver } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { useTranslation } from 'react-i18next'
import type { TFunction } from 'i18next'
import {
  ExternalLink,
  ClipboardCopy,
  CheckCircle2,
  Search,
  Loader2,
  UserCheck,
  UserPlus,
} from 'lucide-react'
import { useMemo, useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Checkbox } from '@/components/ui/checkbox'
import { useAuth } from '@/context/useAuth'
import { useCheckExistingCustomer } from '@/hooks/prism/useCheckExistingCustomer'
import { useRequestPrismSurvey } from '@/hooks/prism/usePrismRequest'
import { usePrismRequestAccess } from '@/hooks/prism/usePrismRequestAccess'
import { useMyPractitioners } from '@/hooks/prism/useMyPractitioners'
import { PrismRequestApprovalNotice } from '@/components/prism/PrismRequestApprovalNotice'
import {
  apiErrorMessage,
  isApprovalRequiredError,
  isOtherEmail,
  practitionerChoiceFrom,
  type PractitionerChoice,
} from '@/services/prism/prism'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Input } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'
import { Separator } from '@/components/ui/separator'
import { QUEST_TYPE_OPTIONS, PRISM_LANGUAGES } from '@/constants/prism'
import { withPrism } from "@/lib/withPrism"

// ── Zod Schema ─────────────────────────────────────────────────────
/** Roles that raise PRISM surveys for other people (super-admin is checked separately). */
const OPERATOR_ROLES = ['practitioner', 'distributor', 'company-admin'] as const

// Covers all fields needed by PRISM CreateCandidate + IG user registration

function makeInitiateSchema(t: TFunction) {
  return z.object({
    // User / candidate details
    forename: z.string().min(1, t('initiateForm.errFirstName', { defaultValue: 'First name is required' })).max(50),
    surname: z.string().min(1, t('initiateForm.errLastName', { defaultValue: 'Last name is required' })).max(50),
    email: z.string().email(t('initiateForm.errEmail', { defaultValue: 'Enter a valid email address' })),
    organisation: z.string().min(1, t('initiateForm.errOrganisation', { defaultValue: 'Organisation is required' })).max(100),

    // Questionnaire config
    questionnaireTypeId: z.coerce.number({
      error: t('initiateForm.errQuestionnaireType', { defaultValue: 'Select a questionnaire type' }),
    }),
    languageId: z.coerce.number().default(1),
    reference: z.string().max(100).optional(),

    // PRISM options
    createUser: z.boolean().default(true),
    isGift: z.boolean().default(false),
    shareWithPractitioner: z.boolean().default(false),

    // Only when the survey is for an email that is not the caller's own: the
    // PRISM Practitioner who authorised it, and the caller's confirmation.
    practitionerName: z.string().max(200).optional(),
    practitionerConfirmed: z.boolean().default(false),
  })
}

type InitiateFormValues = z.infer<ReturnType<typeof makeInitiateSchema>>

/** The schema, with the "someone else's email" rule bound to this account. */
function schemaFor(accountEmail: string, t: TFunction) {
  return makeInitiateSchema(t).superRefine((v, ctx) => {
    if (!isOtherEmail(v.email, accountEmail)) return
    if (!v.practitionerName?.trim()) {
      ctx.addIssue({
        code: 'custom',
        path: ['practitionerName'],
        message: t('initiateForm.errPractitionerName', { defaultValue: 'Name the PRISM Practitioner who authorised a survey for this email' }),
      })
    }
    if (!v.practitionerConfirmed) {
      ctx.addIssue({
        code: 'custom',
        path: ['practitionerConfirmed'],
        message: t('initiateForm.errPractitionerConfirm', { defaultValue: 'Confirm the practitioner authorised it' }),
      })
    }
  })
}

type PrismInitiateFormProps = {
  /** Disable the form (e.g. when an active assessment exists) */
  disabled?: boolean
  /** Pre-fill values from auth context or parent */
  defaultValues?: Partial<InitiateFormValues>
  /**
   * Optional submit observer. Fired *in addition to* the real API call —
   * it does NOT replace it. Provided for the dev harness, which logs the
   * values/payload it receives.
   */
  onSubmit?: (values: InitiateFormValues, apiPayload: Record<string, unknown>) => void
  /**
   * Harness mode. When true the form does NOT call the API — it renders
   * the payload preview and a simulated questionnaire link instead. Used
   * only by `/dev/prism-test-harness`. Defaults to false, so the real
   * pages submit against `POST /v1/prism/requests`.
   */
  showPayloadPreview?: boolean
}

export default function PrismInitiateForm({
  disabled = false,
  defaultValues,
  onSubmit: onSubmitProp,
  showPayloadPreview = false,
}: PrismInitiateFormProps) {
  const { t } = useTranslation('prismUi')
  const [submittedPayload, setSubmittedPayload] = useState<Record<string, unknown> | null>(null)
  const [questionnaireUrl, setQuestionnaireUrl] = useState<string | null>(null)
  const [submitted, setSubmitted] = useState(false)
  const [copied, setCopied] = useState(false)
  const [customerCheck, setCustomerCheck] = useState<{
    exists: boolean
    message?: string
    actionUrl?: string
  } | null>(null)

  // PC-1b: set when the server asks which of the caller's own practitioners
  // this survey is raised under. `pendingValues` is the submission to repeat.
  const [choices, setChoices] = useState<PractitionerChoice[] | null>(null)
  const [pending, setPending] = useState<{
    values: InitiateFormValues
    apiPayload: Record<string, unknown>
  } | null>(null)
  const [chosen, setChosen] = useState<string>('')

  const checkCustomer = useCheckExistingCustomer()
  const requestSurvey = useRequestPrismSurvey()
  const { user, hasRole } = useAuth()
  // Pre-paid (isGift) is super-admin only; the server refuses it for anyone else.
  const isSuperAdmin = hasRole('super-admin')
  // WALK-1: the operator roles that raise surveys for other people see the full
  // CreateCandidate form — the same set the server lets look anyone up on
  // check-customer. Everyone else is requesting their OWN survey, so the
  // operator-only controls (existing-customer lookup, internal reference,
  // "create PRISM user account") and the CreateCandidate copy are hidden.
  // Presentation only: the server remains the gate on every field.
  const isOperator =
    showPayloadPreview || isSuperAdmin || OPERATOR_ROLES.some((r) => hasRole(r))
  // Prior approval (2026-10-26). Read up front so a blocked caller sees why
  // before filling in the form. The server is the gate; while this read is
  // loading or failed the form stays usable and a refusal shows the notice.
  const access = usePrismRequestAccess({ enabled: !showPayloadPreview })
  const [approvalRefused, setApprovalRefused] = useState(false)
  const blocked =
    !showPayloadPreview && (approvalRefused || access.data?.allowed === false)
  const accountEmail = (access.data?.account?.email || user?.email || '').trim()
  const accountName = access.data?.account?.name || user?.fullName || user?.name || ''
  const resolver = useMemo(
    () => zodResolver(schemaFor(accountEmail, t)) as Resolver<InitiateFormValues>,
    [accountEmail, t],
  )
  // Offered only when the server says the caller has a practitioner to share
  // with. A failed read hides the option; it never blocks the request.
  const mine = useMyPractitioners({ enabled: !showPayloadPreview })
  const shareable = mine.data?.enabled ? mine.data.practitioners : []
  const shareLabel =
    shareable.length === 1
      ? t('initiateForm.shareWithOne', {
          defaultValue: 'Share my results with {{name}}',
          name: shareable[0].displayName,
        })
      : t('initiateForm.shareWithChosen', { defaultValue: 'Share my results with the practitioner I choose' })

  const form = useForm<InitiateFormValues>({
    resolver,
    defaultValues: {
      forename: '',
      surname: '',
      email: '',
      organisation: '',
      languageId: 1,
      reference: '',
      createUser: true,
      isGift: false,
      shareWithPractitioner: false,
      practitionerName: '',
      practitionerConfirmed: false,
      ...defaultValues,
    },
  })
  const otherEmail = isOtherEmail(form.watch('email'), accountEmail)
  const formDisabled = disabled || blocked

  async function onSubmit(values: InitiateFormValues) {
    // Build the full PRISM CreateCandidate-compatible payload.
    // The top-level fields here mirror `InitiateAssessmentRequest` exactly
    // (the shape sent to POST /v1/prism/initiate), with isGift passed through
    // (true auto-unlocks the report). Note: `createUser` is NOT part of
    // InitiateAssessmentRequest — it only informs the PRISM CreateCandidate
    // mapping below and is not transmitted as a top-level field.
    //
    // `Gender` is deliberately absent. PRISM Service Library API v2.5
    // §5.1.2.10 defines it as a boolean used "only in some languages when
    // gender is required in order to display the correct report text" — it
    // has no effect on scoring, and IG runs English (LangID 1 / 25), which
    // has no grammatical gender. Omitting it lets the backend default apply
    // (`CreateRequestBody.gender = False`), which is the same path the Honor
    // vertical has used against live PRISM since launch.
    const apiPayload = {
      // IG backend fields — these match InitiateAssessmentRequest
      userId: 'auto-generated',
      forename: values.forename,
      surname: values.surname,
      email: values.email,
      organisation: values.organisation,
      reference: values.reference || `IG-${Date.now()}`,
      questionnaireTypeId: values.questionnaireTypeId,
      languageId: values.languageId,
      isGift: isSuperAdmin && values.isGift,

      // These map to PRISM CreateCandidate fields (backend handles SiteID/ClientID)
      _prismMapping: {
        SiteID: '(injected by backend)',
        ClientID: '(injected by backend)',
        ExternalIdent: '(auto-generated from userId)',
        ParentExternalIdent: '(from user organisation ID)',
        Forename: values.forename,
        Surname: values.surname,
        Organisation: values.organisation,
        Reference: values.reference || `IG-${Date.now()}`,
        Email: values.email,
        LangID: values.languageId,
        QTypeID: values.questionnaireTypeId,
        // CreateUser is a PRISM CreateCandidate hint only — it is not part of
        // InitiateAssessmentRequest and is not sent as a top-level field.
        CreateUser: values.createUser,
        IsGift: isSuperAdmin && values.isGift,
        AccID: 0,
      },
    }

    // ── Harness mode — preview only, no network call ──
    if (showPayloadPreview) {
      setSubmittedPayload(apiPayload)
      setSubmitted(true)
      // Simulate a questionnaire URL response
      setQuestionnaireUrl(
        `https://staging.prismbrainmapping.com/questionnaire/demo?ext=${encodeURIComponent(values.email)}`,
      )
      onSubmitProp?.(values, apiPayload)
      return
    }

    // ── Real submit — POST /v1/prism/requests (agent-engine) ──
    await submitRequest(values, apiPayload)
  }

  async function submitRequest(
    values: InitiateFormValues,
    apiPayload: Record<string, unknown>,
    practitionerSub?: string,
  ) {
    try {
      const res = await requestSurvey.mutateAsync({
        forename: values.forename,
        surname: values.surname,
        email: values.email,
        organisation: values.organisation || undefined,
        qtype_id: values.questionnaireTypeId,
        lang_id: values.languageId,
        isGift: isSuperAdmin && values.isGift,
        ...(isOtherEmail(values.email, accountEmail)
          ? {
              practitionerName: values.practitionerName?.trim(),
              practitionerConfirmed: values.practitionerConfirmed,
            }
          : {}),
        ...(practitionerSub ? { practitionerSub } : {}),
        ...(shareable.length > 0 && values.shareWithPractitioner
          ? { shareWithPractitioner: true }
          : {}),
      })

      setChoices(null)
      setPending(null)
      setSubmittedPayload(apiPayload)
      setQuestionnaireUrl(res?.action_url_1 ?? null)
      setSubmitted(true)
      toast.success(
        t('initiateForm.requestedToast', {
          defaultValue: 'PRISM assessment requested — the questionnaire link is ready.',
        }),
      )
      onSubmitProp?.(values, apiPayload)
    } catch (err) {
      const asked = practitionerChoiceFrom(err)
      if (asked) {
        // Not a failure: the server needs to know which of the caller's own
        // practitioners this is for. Nothing was created at PRISM yet.
        setChoices(asked)
        setPending({ values, apiPayload })
        setChosen('')
        return
      }
      if (isApprovalRequiredError(err)) {
        // Not a failure of the form: requests need approval first. Show the
        // notice and its dialog instead of an error toast.
        setApprovalRefused(true)
        void access.refetch()
        return
      }
      // A structured `detail` must never reach the toast as "[object Object]".
      const detail = apiErrorMessage(err)
      toast.error(
        detail
          ? t('initiateForm.requestFailedDetail', {
              defaultValue: 'Failed to request PRISM assessment: {{detail}}',
              detail,
            })
          : t('initiateForm.requestFailed', {
              defaultValue: 'Failed to request PRISM assessment. Please try again.',
            }),
      )
    }
  }

  async function submitWithPractitioner() {
    if (!pending || !chosen) return
    await submitRequest(pending.values, pending.apiPayload, chosen)
  }

  async function handleCheckCustomer() {
    // Validate just the fields the lookup needs (email + questionnaire type).
    const ok = await form.trigger(['email', 'questionnaireTypeId'])
    if (!ok) return

    const values = form.getValues()
    const res = await checkCustomer.mutateAsync({
      email: values.email,
      questionnaireTypeId: values.questionnaireTypeId,
      forename: values.forename || undefined,
      surname: values.surname || undefined,
    })
    setCustomerCheck({
      exists: res?.exists ?? false,
      message: res?.response_message,
      actionUrl: res?.action_url,
    })
  }

  function handleCopyPayload() {
    if (submittedPayload) {
      navigator.clipboard.writeText(JSON.stringify(submittedPayload, null, 2))
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    }
  }

  function handleReset() {
    setSubmittedPayload(null)
    setQuestionnaireUrl(null)
    setSubmitted(false)
    form.reset()
  }

  // The candidate's name is bolded, so the sentence is split at the {{name}}
  // slot rather than concatenated: word order stays the translator's.
  const NAME_SLOT = '\u0001'
  const [submittedBefore, submittedAfter = ''] = t('initiateForm.submittedDescription', {
    defaultValue: 'The PRISM questionnaire has been created for {{name}}',
    name: NAME_SLOT,
  }).split(NAME_SLOT)

  // ── Success state ──
  // Gated on `submitted`, NOT on the presence of a questionnaire URL — a
  // request that succeeds without an `action_url_1` must still confirm to
  // the user rather than silently leaving them on the form.
  if (submitted) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <CheckCircle2 className="h-5 w-5 text-green-500" />
            {t('initiateForm.submittedTitle', { defaultValue: 'Assessment Request Submitted' })}
          </CardTitle>
          <CardDescription>
            {submittedBefore}
            <strong>
              {form.getValues('forename')} {form.getValues('surname')}
            </strong>
            {submittedAfter}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {/* Questionnaire link — PRISM does not always return one
              immediately; fall back to an explanatory note. */}
          {questionnaireUrl ? (
            <div className="rounded-lg border bg-muted/50 p-4 space-y-2">
              <p className="text-sm font-medium">{t('initiateForm.questionnaireLink', { defaultValue: 'Questionnaire Link' })}</p>
              <p className="text-xs text-muted-foreground break-all">
                {questionnaireUrl}
              </p>
              <Button size="sm" asChild>
                <a href={questionnaireUrl} target="_blank" rel="noopener noreferrer">
                  {t('initiateForm.openQuestionnaire', { defaultValue: 'Open Questionnaire' })} <ExternalLink className="ml-1 h-3.5 w-3.5" />
                </a>
              </Button>
            </div>
          ) : (
            <div className="rounded-lg border bg-muted/50 p-4">
              <p className="text-sm text-muted-foreground">
                {withPrism(t('initiateForm.noLinkYet', {
                  defaultValue:
                    'PRISM has accepted the request but has not returned a questionnaire link yet. The candidate will receive the questionnaire by email, and the link will appear here once PRISM issues it.',
                }))}
              </p>
            </div>
          )}

          {/* API Payload preview */}
          {showPayloadPreview && (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <p className="text-sm font-medium">
                  {withPrism(t('initiateForm.apiPayload', { defaultValue: 'API Payload (sent to IG backend → PRISM)' }))}
                </p>
                <Button variant="ghost" size="sm" onClick={handleCopyPayload}>
                  {copied ? (
                    <CheckCircle2 className="mr-1 h-3.5 w-3.5 text-green-500" />
                  ) : (
                    <ClipboardCopy className="mr-1 h-3.5 w-3.5" />
                  )}
                  {copied ? t('initiateForm.copied', { defaultValue: 'Copied' }) : t('initiateForm.copy', { defaultValue: 'Copy' })}
                </Button>
              </div>
              <pre className="max-h-80 overflow-auto rounded-lg bg-slate-950 p-4 text-xs text-slate-300">
                {JSON.stringify(submittedPayload, null, 2)}
              </pre>
            </div>
          )}

          <Button variant="outline" onClick={handleReset}>
            {t('initiateForm.submitAnother', { defaultValue: 'Submit Another Request' })}
          </Button>
        </CardContent>
      </Card>
    )
  }

  // ── Form ──
  return (
    <Card>
      <CardHeader>
        {isOperator ? (
          <>
            <CardTitle>{withPrism(t('initiateForm.formTitle', { defaultValue: 'Request PRISM Assessment' }))}</CardTitle>
            <CardDescription>
              {withPrism(t('initiateForm.formDescription', {
                defaultValue:
                  'Register a user and request a PRISM Brain Mapping questionnaire. All fields map to the PRISM CreateCandidate API.',
              }))}
            </CardDescription>
          </>
        ) : (
          <>
            <CardTitle>{withPrism(t('initiateForm.clientFormTitle', { defaultValue: 'Request your PRISM assessment' }))}</CardTitle>
            <CardDescription>
              {withPrism(t('initiateForm.clientFormDescription', {
                defaultValue:
                  'Confirm your details and choose your questionnaire to get the link to your PRISM Brain Mapping questionnaire.',
              }))}
            </CardDescription>
          </>
        )}
      </CardHeader>
      <CardContent className="space-y-6">
        {blocked && (
          <PrismRequestApprovalNotice
            state={access.data}
            fallbackAccount={{ name: accountName, email: accountEmail }}
            defaultOpen={approvalRefused}
          />
        )}
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
            {/* ── Check existing customer (operators only — WALK-1) ── */}
            {isOperator && (
            <>
            <div className="rounded-lg border bg-muted/40 p-3 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="space-y-0.5">
                  <p className="text-sm font-medium">{withPrism(t('initiateForm.alreadyCustomer', { defaultValue: 'Already a PRISM customer?' }))}</p>
                  <p className="text-xs text-muted-foreground">
                    {t('initiateForm.checkHelp', {
                      defaultValue:
                        'Check by email and questionnaire type — an existing customer can still request a new report without recreating the account.',
                    })}
                  </p>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleCheckCustomer}
                  disabled={formDisabled || checkCustomer.isPending}
                >
                  {checkCustomer.isPending ? (
                    <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
                  ) : (
                    <Search className="mr-1.5 h-4 w-4" />
                  )}
                  {t('initiateForm.checkExisting', { defaultValue: 'Check existing customer' })}
                </Button>
              </div>

              {customerCheck && (
                <div className="flex flex-col gap-2 pt-1 sm:flex-row sm:items-center">
                  {customerCheck.exists ? (
                    <Badge
                      variant="secondary"
                      className="bg-green-100 text-green-800 dark:bg-green-950 dark:text-green-300"
                    >
                      <UserCheck className="h-3 w-3" />
                      {withPrism(t('initiateForm.customerFound', { defaultValue: 'Existing PRISM customer found' }))}
                    </Badge>
                  ) : (
                    <Badge variant="outline">
                      <UserPlus className="h-3 w-3" />
                      {t('initiateForm.noRecord', { defaultValue: 'No existing record' })}
                    </Badge>
                  )}
                  <p className="text-xs text-muted-foreground">
                    {customerCheck.message ??
                      (customerCheck.exists
                        ? t('initiateForm.existsHint', {
                            defaultValue:
                              'You can still request a new report — submit below to create another questionnaire for them.',
                          })
                        : t('initiateForm.newHint', {
                            defaultValue: 'A new customer will be created when you submit.',
                          }))}
                  </p>
                  {customerCheck.exists && customerCheck.actionUrl && (
                    <Button size="sm" variant="ghost" asChild>
                      <a
                        href={customerCheck.actionUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        {withPrism(t('initiateForm.openInPrism', { defaultValue: 'Open in PRISM' }))}
                        <ExternalLink className="ml-1 h-3.5 w-3.5" />
                      </a>
                    </Button>
                  )}
                </div>
              )}
            </div>

            <Separator />
            </>
            )}

            {/* ── Section: User Details ── */}
            <div className="space-y-1">
              <h3 className="text-sm font-semibold">{t('initiateForm.candidateDetails', { defaultValue: 'Candidate Details' })}</h3>
              <p className="text-xs text-muted-foreground">
                {withPrism(t('initiateForm.candidateDetailsHelp', { defaultValue: 'Personal information for PRISM registration' }))}
              </p>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <FormField
                control={form.control}
                name="forename"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t('initiateForm.firstName', { defaultValue: 'First Name *' })}</FormLabel>
                    <FormControl>
                      <Input
                        placeholder={t('initiateForm.firstNamePlaceholder', { defaultValue: 'Jane' })}
                        disabled={formDisabled}
                        {...field}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="surname"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t('initiateForm.lastName', { defaultValue: 'Last Name *' })}</FormLabel>
                    <FormControl>
                      <Input
                        placeholder={t('initiateForm.lastNamePlaceholder', { defaultValue: 'Smith' })}
                        disabled={formDisabled}
                        {...field}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <FormField
              control={form.control}
              name="email"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t('initiateForm.email', { defaultValue: 'Email Address *' })}</FormLabel>
                  <FormControl>
                    <Input
                      type="email"
                      placeholder={t("studioUi:prism.prismInitiateForm.janeSmithCompanyCom", { defaultValue: "jane.smith@company.com" })}
                      disabled={formDisabled}
                      {...field}
                    />
                  </FormControl>
                  <FormDescription>
                    {/* Deliberately NOT "PRISM will email this address".
                        We make no such call — there is no SES send in the
                        request route — and whether PRISM emails the candidate
                        is their configuration, unverified by us. Promising
                        delivery here made users wait for mail that may never
                        arrive instead of using the link we show on submit. */}
                    {withPrism(t('initiateForm.emailHelp', {
                      defaultValue:
                        'Identifies the candidate to PRISM. The questionnaire link appears here on submit — use that to start the survey',
                    }))}
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />

            {otherEmail && (
              <div className="rounded-lg border border-amber-300 bg-amber-50 p-3 space-y-3 dark:border-amber-700 dark:bg-amber-950/40">
                <p className="text-sm">
                  {withPrism(t('initiateForm.otherEmailNotice', {
                    defaultValue:
                      "This email is not your account's. A survey for someone else needs the PRISM Practitioner who authorised it.",
                  }))}
                </p>
                <FormField
                  control={form.control}
                  name="practitionerName"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{withPrism(t('initiateForm.practitionerAuthorised', { defaultValue: 'PRISM Practitioner who authorised it *' }))}</FormLabel>
                      <FormControl>
                        <Input
                          placeholder={t('initiateForm.practitionerPlaceholder', { defaultValue: "Practitioner's name" })}
                          disabled={formDisabled}
                          {...field}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="practitionerConfirmed"
                  render={({ field }) => (
                    <FormItem className="flex items-center gap-2 space-y-0">
                      <FormControl>
                        <Checkbox
                          checked={field.value}
                          onCheckedChange={(v) => field.onChange(v === true)}
                          disabled={formDisabled}
                        />
                      </FormControl>
                      <FormLabel className="text-sm font-normal">
                        {t('initiateForm.practitionerConfirm', { defaultValue: 'I confirm this practitioner authorised a survey for this person' })}
                      </FormLabel>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
            )}

            <FormField
              control={form.control}
              name="organisation"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t('initiateForm.organisation', { defaultValue: 'Organisation *' })}</FormLabel>
                  <FormControl>
                    <Input placeholder={t('initiateForm.organisationPlaceholder', { defaultValue: 'Acme Corp' })} disabled={formDisabled} {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <Separator />

            {/* ── Section: Questionnaire Config ── */}
            <div className="space-y-1">
              <h3 className="text-sm font-semibold">{t('initiateForm.questionnaireConfig', { defaultValue: 'Questionnaire Configuration' })}</h3>
              <p className="text-xs text-muted-foreground">
                {withPrism(t('initiateForm.questionnaireConfigHelp', { defaultValue: 'Select the type and language for the PRISM questionnaire' }))}
              </p>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <FormField
                control={form.control}
                name="questionnaireTypeId"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t('initiateForm.questionnaireType', { defaultValue: 'Questionnaire Type *' })}</FormLabel>
                    <Select
                      onValueChange={field.onChange}
                      defaultValue={field.value?.toString()}
                      disabled={formDisabled}
                    >
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder={t('initiateForm.selectType', { defaultValue: 'Select type' })} />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {QUEST_TYPE_OPTIONS.map((opt) => (
                          <SelectItem key={opt.id} value={opt.id.toString()}>
                            {opt.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormDescription>
                      {t('initiateForm.tierHelp', { defaultValue: 'Foundation → Personal → Professional (upgradeable)' })}
                    </FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="languageId"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t('initiateForm.language', { defaultValue: 'Language' })}</FormLabel>
                    <Select
                      onValueChange={field.onChange}
                      defaultValue={field.value?.toString()}
                      disabled={formDisabled}
                    >
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder={t('initiateForm.selectLanguage', { defaultValue: 'Select language' })} />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {PRISM_LANGUAGES.map((lang) => (
                          <SelectItem key={lang.id} value={lang.id.toString()}>
                            {lang.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            {isOperator && (
            <FormField
              control={form.control}
              name="reference"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t('initiateForm.reference', { defaultValue: 'Internal Reference' })}</FormLabel>
                  <FormControl>
                    <Input
                      placeholder={t('initiateForm.referencePlaceholder', { defaultValue: 'e.g. EMP-2026-042, Q1-Review' })}
                      disabled={formDisabled}
                      {...field}
                    />
                  </FormControl>
                  <FormDescription>
                    {t('initiateForm.referenceHelp', { defaultValue: 'Optional reference for tracking within your organisation' })}
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />
            )}

            {/* ── PRISM Options: operators only. Neither switch applies to a
                client: createUser is never sent, isGift is super-admin. ── */}
            {isOperator && (
            <>
            <Separator />

            {/* ── Section: PRISM Options ── */}
            <div className="space-y-1">
              <h3 className="text-sm font-semibold">{withPrism(t('initiateForm.options', { defaultValue: 'PRISM Options' }))}</h3>
              <p className="text-xs text-muted-foreground">
                {t('initiateForm.optionsHelp', { defaultValue: 'Account creation and payment settings' })}
              </p>
            </div>

            <div className="space-y-4">
              <FormField
                control={form.control}
                name="createUser"
                render={({ field }) => (
                  <FormItem className="flex items-center justify-between rounded-lg border p-3">
                    <div className="space-y-0.5">
                      <FormLabel className="text-sm font-medium">
                        {withPrism(t('initiateForm.createUser', { defaultValue: 'Create PRISM User Account' }))}
                      </FormLabel>
                      <FormDescription>
                        {withPrism(t('initiateForm.createUserHelp', {
                          defaultValue:
                            'Creates a login on the PRISM platform for this candidate. Only needed for first-time users.',
                        }))}
                      </FormDescription>
                    </div>
                    <FormControl>
                      <Switch
                        checked={field.value}
                        onCheckedChange={field.onChange}
                        disabled={formDisabled}
                      />
                    </FormControl>
                  </FormItem>
                )}
              />

              {isSuperAdmin && (
              <FormField
                control={form.control}
                name="isGift"
                render={({ field }) => (
                  <FormItem className="flex items-center justify-between rounded-lg border p-3">
                    <div className="space-y-0.5">
                      <FormLabel className="text-sm font-medium">
                        {t('initiateForm.gift', { defaultValue: 'Gift / Pre-paid' })}
                      </FormLabel>
                      <FormDescription>
                        {t('initiateForm.giftHelp', {
                          defaultValue:
                            'Auto-marks as paid — the report will be immediately available without calling UnlockReport',
                        })}
                      </FormDescription>
                    </div>
                    <FormControl>
                      <Switch
                        checked={field.value}
                        onCheckedChange={field.onChange}
                        disabled={formDisabled}
                      />
                    </FormControl>
                  </FormItem>
                )}
              />
              )}
            </div>
            </>
            )}

            {shareable.length > 0 && (
              <FormField
                control={form.control}
                name="shareWithPractitioner"
                render={({ field }) => (
                  <FormItem className="flex items-center justify-between rounded-lg border p-3">
                    <div className="space-y-0.5">
                      <FormLabel className="text-sm font-medium">{shareLabel}</FormLabel>
                      <FormDescription>
                        {withPrism(t('initiateForm.shareHelp', {
                          defaultValue:
                            'When your report is ready they will be able to see your PRISM profile. You can stop sharing at any time from Sharing.',
                        }))}
                      </FormDescription>
                    </div>
                    <FormControl>
                      <Switch
                        aria-label={shareLabel}
                        checked={field.value}
                        onCheckedChange={field.onChange}
                        disabled={formDisabled}
                      />
                    </FormControl>
                  </FormItem>
                )}
              />
            )}

            {/* ── Practitioner choice (PC-1b) ── */}
            {choices && (
              <fieldset
                className="rounded-lg border border-amber-300 bg-amber-50 p-4 space-y-3"
                aria-describedby="practitioner-choice-help"
              >
                <legend className="px-1 text-sm font-medium">
                  {t('initiateForm.choiceLegend', { defaultValue: 'Which practitioner is this assessment for?' })}
                </legend>
                <p id="practitioner-choice-help" className="text-sm text-muted-foreground">
                  {withPrism(t('initiateForm.choiceHelp', {
                    defaultValue:
                      'You work with more than one practitioner. Choose whose PRISM account this survey is raised under.',
                  }))}
                </p>
                <div className="space-y-2">
                  {choices.map((c) => (
                    <label key={c.practitionerSub} className="flex items-center gap-2 text-sm">
                      <input
                        type="radio"
                        name="practitioner-choice"
                        value={c.practitionerSub}
                        checked={chosen === c.practitionerSub}
                        onChange={() => setChosen(c.practitionerSub)}
                      />
                      {c.displayName}
                    </label>
                  ))}
                </div>
                <Button
                  type="button"
                  onClick={submitWithPractitioner}
                  disabled={!chosen || requestSurvey.isPending}
                >
                  {t('initiateForm.requestUnder', { defaultValue: 'Request under this practitioner' })}
                </Button>
              </fieldset>
            )}

            {/* ── Submit ── */}
            <div className="flex items-center gap-3 pt-2">
              <Button type="submit" disabled={formDisabled || requestSurvey.isPending}>
                {requestSurvey.isPending && (
                  <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
                )}
                {requestSurvey.isPending
                  ? t('initiateForm.requesting', { defaultValue: 'Requesting…' })
                  : t('initiateForm.requestAssessment', { defaultValue: 'Request Assessment' })}
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => form.reset()}
                disabled={formDisabled || requestSurvey.isPending}
              >
                {t('initiateForm.clearForm', { defaultValue: 'Clear Form' })}
              </Button>
            </div>
          </form>
        </Form>
      </CardContent>
    </Card>
  )
}
