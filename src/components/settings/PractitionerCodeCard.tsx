import { useState } from "react"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import type { z } from "zod"
import { KeyRound, Loader2 } from "lucide-react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { useRedeemPractitionerCode } from "@/hooks/user/useRedeemPractitionerCode"
import { useShareOnConnect } from "@/hooks/practitioner/useClientInvites"
import { registryErrorSummary } from "@/services/super-admin/practitioner-registry/registryErrors"
import { codeSchema } from "./practitionerCode.schema"
import { useTranslation } from "react-i18next"
import { withPrism } from "@/lib/withPrism"

/**
 * "Have a practitioner code?" — Settings card for a client who signed up on
 * their own and later engaged a practitioner (Practitioner Programme PC-1c).
 *
 * They type the code their practitioner gave them once, and become that
 * practitioner's client. Nothing here lists or searches practitioners: the code
 * is the only way in, so the card can disclose nobody.
 *
 * The format check (`practitionerCode.schema.ts`) catches a typo before it
 * spends one of the account's limited attempts. The server remains authoritative.
 */

type CodeInput = z.input<typeof codeSchema>
type CodeOutput = z.output<typeof codeSchema>

export default function PractitionerCodeCard() {
  const { t } = useTranslation("accountUi")
  // P-C: true → the disclosure shows before Connect and the code carries the
  // acknowledgement; false or not yet known → today's card, and nothing is shared.
  const shareOnConnect = useShareOnConnect().data?.shareOnConnect === true
  const redeem = useRedeemPractitionerCode(shareOnConnect)
  const [linkedTo, setLinkedTo] = useState<string | null>(null)
  const form = useForm<CodeInput, unknown, CodeOutput>({
    resolver: zodResolver(codeSchema),
    defaultValues: { code: "" },
  })

  const onSubmit = form.handleSubmit((values) => {
    setLinkedTo(null)
    redeem.mutate(values.code, {
      onSuccess: (res) => {
        setLinkedTo(res.practitionerName)
        form.reset({ code: "" })
      },
    })
  })

  const fieldError = form.formState.errors.code?.message

  return (
    <Card className="shadow-sm">
      <CardHeader className="text-left">
        <CardTitle className="flex items-center gap-2 text-lg font-semibold">
          <KeyRound className="h-5 w-5" aria-hidden />
          {t("practitionerCodeCard.haveAPractitionerCode", { defaultValue: "Have a practitioner code?" })}
        </CardTitle>
        <p className="text-sm text-muted-foreground">
          {withPrism(t("practitionerCodeCard.ifYouAreWorkingWithA", { defaultValue: "If you are working with a PRISM practitioner, enter the code they gave you to connect your account to theirs." }))}
        </p>
        {shareOnConnect && (
          <p id="practitioner-code-share" className="text-sm text-muted-foreground" data-testid="practitioner-code-share">
            {withPrism(
              t("practitionerCodeCard.sharesWith", {
                defaultValue:
                  "Connecting shares your goals, PRISM results and assessments with your practitioner. You can turn this off at any time in Settings → Sharing.",
              }),
            )}
          </p>
        )}
      </CardHeader>
      <CardContent className="text-left">
        <form onSubmit={onSubmit} className="flex flex-col gap-2 sm:flex-row sm:items-end" noValidate>
          <div className="flex-1 space-y-1">
            <Label htmlFor="practitioner-code">{t("practitionerCodeCard.practitionerCode", { defaultValue: "Practitioner code" })}</Label>
            <Input
              id="practitioner-code"
              autoComplete="off"
              placeholder={t("practitionerCodeCard.abcDefGhj", { defaultValue: "ABC-DEF-GHJ" })}
              aria-invalid={!!fieldError}
              {...form.register("code")}
            />
          </div>
          <Button
            type="submit"
            disabled={redeem.isPending}
            aria-describedby={shareOnConnect ? "practitioner-code-share" : undefined}
          >
            {redeem.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden />}
            {t("practitionerCodeCard.connect", { defaultValue: "Connect" })}
          </Button>
        </form>
        {fieldError && (
          <p role="alert" className="mt-2 text-sm text-destructive">
            {fieldError}
          </p>
        )}
        {redeem.error && !fieldError && (
          <p role="alert" className="mt-2 text-sm text-destructive">
            {registryErrorSummary(redeem.error, t("practitionerCodeCard.thatCodeCouldNotBeUsed", { defaultValue: "That code could not be used. Please try again." }))}
          </p>
        )}
        {linkedTo && (
          <p role="status" className="mt-2 text-sm text-emerald-700">
            {t("practitionerCodeCard.youAreNowConnectedTo", { defaultValue: "You are now connected to {{name}}.", name: linkedTo })}
          </p>
        )}
      </CardContent>
    </Card>
  )
}
