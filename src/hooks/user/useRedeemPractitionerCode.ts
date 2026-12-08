import { useMutation } from "@tanstack/react-query"
import { redeemPractitionerCode } from "@/services/practitioner-code/practitionerCode.service"

/**
 * Mutation: enter a practitioner code (PC-1c). `shareAcknowledged`: the card
 * showed the P-C sharing disclosure before the click.
 */
export function useRedeemPractitionerCode(shareAcknowledged = false) {
  return useMutation({ mutationFn: (code: string) => redeemPractitionerCode(code, shareAcknowledged) })
}
