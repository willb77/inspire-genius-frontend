import type { DocHubError } from "@/services/super-admin/dochub.service"

/**
 * Plain-words text for DocHub self-serve upload: each ingest status and reason code
 * (services/dochub-ingest — validation reasons, extraction outcomes, quarantine), and each
 * upload error kind. Unknown codes are shown as-is rather than hidden, so a new server reason
 * is never rendered as nothing.
 */

const MIB = 1024 * 1024
const KIB = 1024

/** "25 MB" for 25 MiB, "1.5 MB" for fractional, "1000 KB"/"512 bytes" below 1 MiB. Never truncates to 0. */
export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return "an unknown size"
  if (bytes >= MIB) return `${Number((bytes / MIB).toFixed(1))} MB`
  if (bytes >= KIB) return `${Number((bytes / KIB).toFixed(1))} KB`
  return `${bytes} bytes`
}

export type UploadTone = "pending" | "ok" | "warn" | "bad" | "muted"

export interface UploadStatusText {
  label: string
  tone: UploadTone
  detail: string
}

const REJECT_REASONS: Record<string, string> = {
  empty_file: "The file is empty.",
  too_large: "The file is larger than the upload limit.",
  secret_name: "The file name looks like it holds secrets or credentials, so it was refused.",
  no_extension: "The file has no extension, so its type could not be confirmed.",
  legacy_format: "Older Office and RTF files (.doc, .xls, .ppt, .rtf) are not accepted. Save it as .docx, .xlsx or .pptx.",
  macro_enabled: "Macro-enabled Office files are not accepted.",
  archive_not_allowed: "Archives and disk images are not accepted. Upload the documents themselves.",
  active_content_not_allowed: "Executable, script and web-page files are not accepted.",
  unsupported_type: "This file type is not accepted.",
  content_mismatch: "The file's contents do not match its extension.",
  not_utf8_text: "Text files must be UTF-8 encoded.",
  binary_content_in_text_file: "The file contains binary data, so it is not a plain-text file.",
  corrupt_container: "The file could not be opened as a valid Office document.",
  container_too_large_uncompressed: "The document expands to an unreasonable size, so it was refused.",
  unsupported: "The file's contents could not be read as its type.",
  encrypted: "The file is password-protected or encrypted, so it could not be read.",
  corrupt: "The file is damaged and could not be read.",
}

function rejectedDetail(reason: string): string {
  return REJECT_REASONS[reason] ?? (reason ? `Refused by the server (${reason}).` : "Refused by the server.")
}

function quarantinedDetail(reason: string): string {
  if (reason === "scan_unavailable") {
    return "The secret scan could not run, so the file was held back as a precaution. It is not searchable. Try uploading it again later."
  }
  // Reason is the scanner's rule ids (never the matched text).
  const rules = reason ? ` Detected: ${reason.split(",").filter(Boolean).join(", ")}.` : ""
  return `Text that looks like a secret (for example a key, token or password) was found, so the file was held back. It is not searchable and cannot be opened here.${rules}`
}

export function describeUploadStatus(status: string, reason: string): UploadStatusText {
  switch (status) {
    case "initiated":
      return {
        label: "Waiting for the file",
        tone: "pending",
        detail: "The upload was started. If this does not change within a few minutes, the file never arrived; upload it again.",
      }
    case "ingesting":
      return { label: "Checking", tone: "pending", detail: "Scanning and extracting text." }
    case "published":
      return { label: "Published", tone: "ok", detail: "Searchable now." }
    case "no_text":
      return {
        label: "Published, no searchable text",
        tone: "warn",
        detail: "No text could be extracted (for example a scanned PDF), so it is found by name only. It can still be opened.",
      }
    case "rejected":
      return { label: "Rejected", tone: "bad", detail: rejectedDetail(reason) }
    case "quarantined":
      return { label: "Quarantined", tone: "bad", detail: quarantinedDetail(reason) }
    case "unpublished":
      return { label: "Unpublished", tone: "muted", detail: "Removed from search by a super admin." }
    default:
      return { label: status || "Unknown", tone: "muted", detail: reason ? `Reason: ${reason}` : "" }
  }
}

export function isUnpublishable(status: string): boolean {
  return status === "published" || status === "no_text"
}

export interface UploadErrorText {
  title: string
  body: string
}

/**
 * Text for any DocHub error raised by an upload, open or unpublish action. `maxBytes` is the
 * configured upload limit; omit it where no limit applies (open).
 */
export function uploadErrorText(error: DocHubError, maxBytes?: number): UploadErrorText {
  switch (error.kind) {
    case "oversize":
      return { title: "File too large", body: `${maxBytes === undefined ? "The file is larger than the upload limit." : `The limit is ${formatBytes(maxBytes)}.`} Nothing was uploaded.` }
    case "wrong-type":
      return {
        title: "File type or name not accepted",
        body: "Accepted types are listed beside the file picker. Names that look like credentials or secrets are refused too. Nothing was uploaded.",
      }
    case "empty-file":
      return { title: "The file is empty", body: "Nothing was uploaded." }
    case "attestation-required":
      return { title: "Confirmation required", body: "Tick the confirmation box before uploading." }
    case "category-not-allowed":
      return { title: "Category not accepted", body: "Pick a category from the list. The list may have changed; reload the page." }
    case "uploads-disabled":
      return { title: "Uploads are not enabled here", body: "Document upload has been switched off on this environment." }
    case "no-session":
    case "expired":
      return { title: "Your session has expired", body: "Sign in to InspiresGenius again, then retry." }
    case "forbidden":
      return { title: "Super-admin access is required", body: "Your account does not have that access." }
    case "not-found":
      return { title: "Document not available", body: "It may have been unpublished or is still being checked." }
    case "not-published":
      return { title: "Already not published", body: "This document is not published, so there is nothing to unpublish." }
    case "network":
      return { title: "Could not reach the server", body: "Check your connection and try again. Nothing may have been saved." }
    case "storage":
      return { title: "Storage refused the file", body: `${error.message} Try uploading again.` }
    case "index-unavailable":
    case "verify-unavailable":
      return { title: "Temporarily unavailable", body: "This is usually temporary. Try again in a moment." }
    default:
      return { title: "Something went wrong", body: error.message }
  }
}

/**
 * One-line text for a failed library open (GET /open-library). Its own table: the upload texts
 * above talk about unpublishing, which is wrong for a library document.
 */
export function libraryOpenErrorText(error: DocHubError): string {
  switch (error.kind) {
    case "no-session":
    case "expired":
      return "Your session has expired. Sign in again."
    case "library-forbidden":
    case "forbidden":
      return "You don't have access to open this document."
    case "library-copy-missing":
      return "The copy is not available."
    case "library-not-found":
      return "That document is no longer available."
    case "library-no-copy":
      return "There is no private copy of this document yet."
    case "network":
      return "Document Search could not be reached. Check your connection and try again."
    default:
      return "Couldn't open this document just now. Try again."
  }
}
