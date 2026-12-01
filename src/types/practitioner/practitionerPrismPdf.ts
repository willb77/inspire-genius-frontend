/**
 * PRACT-PRISM-PDF-B: a PRISM report PDF a practitioner filed for their OWN
 * records about a linked client. The client never sees these files; the
 * client's own report is a separate thing ("View PRISM report").
 */

/** One filed PDF, as the practitioner's list shows it. */
export interface PractitionerPrismPdfUpload {
  uploadId: string
  /** The name the file had on upload; display only. */
  filename: string | null
  fileSize: number
  uploadedAt: string
}

/** A short-lived URL for one filed PDF. */
export interface PractitionerPrismPdfLink {
  url: string
  filename: string
}

/** Which list to show: by My Clients record, or by the member's account (Studio). */
export type PractitionerPrismPdfSubject = { clientId: string } | { memberId: string }
