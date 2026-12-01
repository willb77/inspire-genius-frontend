// PRACT-PRISM-PDF-B: a practitioner files a linked client's PRISM report PDF for
// their own records, and reads their own filings back.
//
// Calls the coach API at `/v1/agents/coach/*` via `agentApi` (direct-to-ECS),
// like every other coach call. The server decides everything: who may file
// (a practitioner on a live link), who may read (the uploader on a live link,
// or a super-admin), and it never stores the file anywhere the client reads.
// Failures throw so the caller renders the server's own reason.

import { isAxiosError } from "axios"

import { agentApi } from "@/lib/agentApi"
import type {
  PractitionerPrismPdfLink,
  PractitionerPrismPdfSubject,
  PractitionerPrismPdfUpload,
} from "@/types/practitioner/practitionerPrismPdf"

type Envelope<T> = { status?: boolean; data?: T }

type BeUpload = Partial<PractitionerPrismPdfUpload>

function toUpload(u: BeUpload): PractitionerPrismPdfUpload | null {
  if (!u.uploadId) return null
  return {
    uploadId: u.uploadId,
    filename: u.filename ?? null,
    fileSize: u.fileSize ?? 0,
    uploadedAt: u.uploadedAt ?? "",
  }
}

/** The client's PDF, stored as the caller's own filing. Never changes the client's report. */
export async function uploadClientPrismPdf(
  clientId: string,
  file: File,
): Promise<PractitionerPrismPdfUpload> {
  const form = new FormData()
  form.append("file", file)
  const r = await agentApi.post<Envelope<BeUpload>>(
    `/v1/agents/coach/clients/${encodeURIComponent(clientId)}/prism/report-pdf`,
    form,
    { headers: { "Content-Type": "multipart/form-data" } },
  )
  const out = toUpload(r.data?.data ?? {})
  if (!out) throw new Error("The server did not confirm the upload")
  return out
}

/**
 * The caller's own filed PDFs.
 *
 * By client record (My Clients): any failure throws, so the list renders an
 * error rather than looking empty. By member account (Studio): a 404 means the
 * list does not exist for this viewer (a manager, a company-admin, a
 * practitioner without a live link) and resolves to `null` so nothing is shown;
 * any other failure throws.
 */
export async function listPrismPdfUploads(
  subject: PractitionerPrismPdfSubject,
): Promise<PractitionerPrismPdfUpload[] | null> {
  const path =
    "clientId" in subject
      ? `/v1/agents/coach/clients/${encodeURIComponent(subject.clientId)}/prism/report-pdf/uploads`
      : `/v1/agents/coach/members/${encodeURIComponent(subject.memberId)}/prism/report-pdf/uploads`
  try {
    const r = await agentApi.get<Envelope<{ uploads?: BeUpload[] }>>(path)
    const rows = r.data?.data?.uploads ?? []
    return rows.map(toUpload).filter((u): u is PractitionerPrismPdfUpload => u !== null)
  } catch (err) {
    if ("memberId" in subject && isAxiosError(err) && err.response?.status === 404) return null
    throw err
  }
}

/** A fresh 5-minute URL for one filed PDF. */
export async function getPrismPdfUploadUrl(uploadId: string): Promise<PractitionerPrismPdfLink> {
  const r = await agentApi.get<Envelope<{ url?: string; filename?: string }>>(
    `/v1/agents/coach/prism/report-pdf/uploads/${encodeURIComponent(uploadId)}/download`,
  )
  const d = r.data?.data
  if (!d?.url) throw new Error("The server did not return a link to the PDF")
  return { url: d.url, filename: d.filename ?? "prism-report.pdf" }
}
