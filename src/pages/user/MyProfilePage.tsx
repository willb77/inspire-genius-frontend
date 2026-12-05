/**
 * My Profile — the five profile pills on a page of their own (HOME-2, Dec 2026
 * Home Workspace; IG_Home_Redesign_Plan §8).
 *
 * The page is a host and nothing more: `<ProfilePills />` (HOME-1) owns its
 * data hooks and every dialog it opens, so this file wires nothing. Each pill
 * calls exactly what Home's About-you panel calls today.
 *
 * Not `/profile` (`ROUTES.PROFILE`), which is the account-details page and is
 * unchanged. Not on any menu yet — HOME-6 adds it behind the
 * `home_workspace_layout` switch. The page itself is not switch-gated: it only
 * reuses existing actions, so reaching it by URL exposes nothing new.
 *
 * Open to every role (no role prefix, so `ProtectedRoute` lets each through);
 * `UserLayout` resolves the signed-in role's own chrome, as on /my/development.
 */
import UserLayout from "@/layouts/UserLayout"
import { useTranslation } from "react-i18next"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { ProfilePills } from "@/components/profile/ProfilePills"

export default function MyProfilePage() {
  const { t } = useTranslation("accountUi")

  return (
    <UserLayout>
      <div className="mx-auto max-w-4xl px-4 py-6 sm:px-6" data-testid="my-profile">
        <h1 className="mb-5 text-xl font-semibold tracking-tight">
          {t("myProfile.title", "My Profile")}
        </h1>
        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              {t("myProfile.materialTitle", "Your profile material")}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <ProfilePills />
          </CardContent>
        </Card>
      </div>
    </UserLayout>
  )
}
