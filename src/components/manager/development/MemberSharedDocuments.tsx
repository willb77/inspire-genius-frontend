/**
 * Documents the member has shared with you — résumé / bio, listed by name.
 *
 * Three honest states that must never look alike:
 *   - the read failed            -> an alert, never an empty list
 *   - the member has not shared  -> says so (the server returned NO rows)
 *   - shared, nothing on file    -> says so
 * Metadata only: the file itself is not opened or downloaded from here.
 */
import { useTranslation } from "react-i18next";
import { FileText } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useMemberDocuments } from "@/hooks/manager/development/useMemberDocuments";

function sizeOf(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "";
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function MemberSharedDocuments({
  memberId,
  memberName,
}: {
  memberId: string;
  memberName: string;
}) {
  const { t, i18n } = useTranslation("managerPages");
  const docs = useMemberDocuments(memberId);

  const kindLabels: Record<string, string> = {
    resume: t("memberSharedDocuments.kind.resume", { defaultValue: "Résumé" }),
    cv: t("memberSharedDocuments.kind.cv", { defaultValue: "CV" }),
    bio: t("memberSharedDocuments.kind.bio", { defaultValue: "Bio" }),
    personal: t("memberSharedDocuments.kind.personal", { defaultValue: "Personal" }),
  }
  const kindLabel = (kind: string): string => kindLabels[kind] ?? kind

  const dateOf = (iso: string | null): string => {
    if (!iso) return "";
    const d = new Date(iso);
    return Number.isNaN(d.getTime())
      ? ""
      : d.toLocaleDateString(i18n.language, { dateStyle: "medium" });
  };

  let body;
  if (docs.isLoading) {
    body = <Skeleton className="h-8 w-full" />;
  } else if (docs.isError || !docs.data) {
    body = (
      <p
        role="alert"
        className="text-sm text-[#B91C1C]"
        data-testid="member-documents-error"
      >
        {t("memberSharedDocuments.failed", { defaultValue: "The documents couldn’t be loaded just now. Try again shortly." })}
      </p>
    );
  } else if (!docs.data.shared) {
    body = (
      <p
        className="text-sm text-[#6b7280]"
        data-testid="member-documents-not-shared"
      >
        {t("memberSharedDocuments.notShared", { defaultValue: "{{name}} has not shared documents with you.", name: memberName })}
      </p>
    );
  } else if (docs.data.documents.length === 0) {
    body = (
      <p className="text-sm text-[#6b7280]" data-testid="member-documents-none">
        {t("memberSharedDocuments.none", { defaultValue: "{{name}} shares documents with you, but none are on file yet.", name: memberName })}
      </p>
    );
  } else {
    body = (
      <ul className="space-y-1.5" data-testid="member-documents-list">
        {docs.data.documents.map((d) => {
          const meta = [kindLabel(d.kind), sizeOf(d.size), dateOf(d.uploadedAt)]
            .filter(Boolean)
            .join(" · ");
          return (
            <li
              key={d.id}
              className="flex items-start gap-2 text-sm text-[#374151]"
            >
              <FileText
                className="mt-0.5 h-4 w-4 shrink-0 text-[#6b7280]"
                aria-hidden="true"
              />
              <span className="min-w-0">
                <span className="block truncate font-medium text-[#111827]">
                  {d.filename}
                </span>
                {meta ? (
                  <span className="block text-xs text-[#6b7280]">{meta}</span>
                ) : null}
              </span>
            </li>
          );
        })}
      </ul>
    );
  }

  return (
    <Card data-testid="member-shared-documents">
      <CardContent className="space-y-2 p-4">
        <h3 className="text-sm font-semibold text-[#111827]">
          {t("memberSharedDocuments.title", { defaultValue: "Documents shared with you" })}
        </h3>
        {body}
      </CardContent>
    </Card>
  );
}

export default MemberSharedDocuments;
