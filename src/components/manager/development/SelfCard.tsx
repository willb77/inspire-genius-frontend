import { Link } from "react-router-dom"
import { HeartPulse } from "lucide-react"
import { useTranslation } from "react-i18next"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Card } from "@/components/ui/card"
import { cn } from "@/lib/utils"
import { ROUTES } from "@/constants/routes"
import { useDevSkin } from "./skin"

function initials(name: string): string {
  return name.trim().split(/\s+/).map((p) => p[0]).join("").slice(0, 2)
}

/**
 * The signed-in practitioner's or manager's own card on the Development Studio.
 *
 * It opens "My development" (`/my/development`), the existing self-scoped page.
 * Nothing here reads the roster or sends an id: the page resolves the person
 * from the token. `/my/*` is open to every role (ProtectedRoute gates role
 * prefixes only), so the link works from either audience's studio.
 */
export function SelfCard({ name }: { name?: string | null }) {
  const { t } = useTranslation("managerPages")
  const sk = useDevSkin()
  const shown = name?.trim() || t("selfCard.you", { defaultValue: "You" })
  return (
    <Card
      data-testid="studio-self-card"
      className={cn("p-4 transition-shadow hover:shadow-md", sk.radius, sk.border200)}
    >
      <Link
        to={ROUTES.MY_DEVELOPMENT}
        className={cn("flex items-center gap-3 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2", sk.focusRing)}
        aria-label={t("selfCard.openMyDevelopment", { defaultValue: "Open my development" })}
      >
        <Avatar className="h-10 w-10">
          <AvatarFallback className={cn("bg-gradient-to-br text-sm font-bold text-white", sk.avatarGradient)}>
            {initials(shown)}
          </AvatarFallback>
        </Avatar>
        <div className="min-w-0 flex-1">
          <div className={cn("truncate text-sm font-semibold", sk.text900)}>{shown}</div>
          <div className={cn("text-xs", sk.text500)}>{t("selfCard.yourOwnDevelopment", { defaultValue: "Your own development" })}</div>
        </div>
        <span className="flex items-center gap-1 text-sm font-medium text-blue-600">
          <HeartPulse className="h-4 w-4" aria-hidden="true" />
          {t("selfCard.openMyDevelopment", { defaultValue: "Open my development" })}
        </span>
      </Link>
    </Card>
  )
}
