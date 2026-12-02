import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"

import * as prismPdf from "@/services/practitioner/practitionerPrismPdf.service"
import type { PractitionerPrismPdfSubject } from "@/types/practitioner/practitionerPrismPdf"

/**
 * PRACT-PRISM-PDF-B: React Query hooks over a practitioner's own filed PRISM
 * report PDFs (Service → Hook → Component).
 */

const KEYS = {
  all: ["practitioner", "prism-pdf-uploads"] as const,
  list: (subject: PractitionerPrismPdfSubject) =>
    "clientId" in subject
      ? (["practitioner", "prism-pdf-uploads", "client", subject.clientId] as const)
      : (["practitioner", "prism-pdf-uploads", "member", subject.memberId] as const),
}

/** The caller's own filed PDFs for one client or one member. `null` = not offered here. */
export function usePractitionerPrismPdfUploads(subject: PractitionerPrismPdfSubject) {
  const id = "clientId" in subject ? subject.clientId : subject.memberId
  return useQuery({
    queryKey: KEYS.list(subject),
    queryFn: () => prismPdf.listPrismPdfUploads(subject),
    enabled: !!id,
  })
}

/** File a client's PRISM report PDF; on success every list of filings refreshes. */
export function useUploadClientPrismPdf() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (args: { clientId: string; file: File }) =>
      prismPdf.uploadClientPrismPdf(args.clientId, args.file),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: KEYS.all })
    },
  })
}

/** A fresh link per click: these expire after five minutes. */
export function usePrismPdfUploadUrl() {
  return useMutation({
    mutationFn: (uploadId: string) => prismPdf.getPrismPdfUploadUrl(uploadId),
  })
}
