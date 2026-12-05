import type { BehavioralProfile, SelfPrismResponse } from "@/types/development"

/**
 * `/me/prism` → the panel's `BehavioralProfile`. Only the fields the panel
 * reads carry data; CliftonStrengths, DISC and the reconciliation are not part
 * of the self read and are left empty rather than invented.
 */
export function toSelfBehavioralProfile(data: SelfPrismResponse): BehavioralProfile {
  return {
    prism: data.dimensions ?? [],
    ...(data.adapted ? { prismAdapted: data.adapted } : {}),
    ...(data.consistent ? { prismConsistent: data.consistent } : {}),
    reconciliation: { headline: "", throughLine: "", discrepancies: [], confidence: "low" },
    coverage: {
      prism: Boolean(data.hasData) && (data.dimensions?.length ?? 0) > 0,
      clifton: false,
      disc: false,
      ...(data.assessedAt ? { prismAssessedAt: data.assessedAt } : {}),
    },
  }
}
