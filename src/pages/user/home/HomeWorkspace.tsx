/**
 * HOME-5 — the Workspace Home (Dec 2026 Home Workspace; CSA rev. 2, Option B).
 *
 * The signed-in `user`'s /home, laid out like the Client Development Studio
 * member page (`MemberDevelopmentWorkspace audience="practitioner"`): the same
 * skin frame, the same persistent header, tab groups beside a Meridian rail —
 * with the person themselves as the subject.
 *
 * ## Why it is composed, not the Studio page with `memberId = me`
 *
 * The Studio page runs on the member dossier, and growth-service refuses a
 * plain `user` their own dossier (`assert_member_access` admits super-admin,
 * org-scoped admins, a practitioner on a live link and a manager with a
 * relationship — never the member). Its goals, notes, gaps, learning,
 * milestones and matches routes are the same, and notes are the coach's own
 * notes about the member, which a self view must never show anyway. So this
 * page reuses what serves a self subject without any change to access rules:
 *   - the frame (`DevSkinProvider` / `DevPageFrame`);
 *   - `BehavioralProfilePanel`, fed from `GET /v1/growth/me/prism`
 *     (`SelfBehavioralProfile`);
 *   - the self-scoped sections `/my/development` already composes, each on
 *     its own `/v1/growth/me/*` route;
 *   - `HomeMeridianTile` as the rail — self-grounded, where the Studio's
 *     `MeridianDevelopmentPanel` grounds every reply in the MEMBER's PRISM.
 *
 * `src/__tests__/homeWorkspaceSelfScope.test.ts` walks this file's imports and
 * fails if any member-scoped hook, panel or dossier call becomes reachable.
 *
 * ## What is deliberately absent
 *
 * - The About-you strip and the Welcome tile (request, 2026-12-04 20:26 EST:
 *   pills only). Recent conversations stay reachable through the tile's
 *   History; the guide films through the header's Videos control; the strip's
 *   "Upload additional info" through the Bio pill's menu.
 * - The Studio header's coach actions: Back to roster, Refresh / Share /
 *   Export of a dossier, Recent activity, and "Open Goals and ask Meridian
 *   about this person". There is no dossier here and no "this person".
 * - The confidence badge and reconciled headline: they come from the dossier.
 *   A confidence nobody computed would be worse than none.
 * - The Career matches, Conversations, Compare and Scenarios groups: no self
 *   route exists for matches (careers are one pill away, Employment &
 *   Education), notes are coach-private, interviews ride the dossier, and
 *   Compare / Scenarios are coach tools. An empty tab for any of them would
 *   read as "nothing yet" when the truth is "not available to you here".
 */
import { useCallback, useMemo, useRef, useState, type CSSProperties, type JSX, type ReactNode } from "react"
import { useTranslation } from "react-i18next"
import UserLayout from "@/layouts/UserLayout"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { cn } from "@/lib/utils"
import { useAuth } from "@/context/useAuth"
import {
  DevPageFrame,
  DevSkinProvider,
  resolveDevV2,
  useDevSkin,
} from "@/components/manager/development/skin"
import { ProfilePills } from "@/components/profile/ProfilePills"
import { ReadingLevelSlider } from "@/components/profile/ReadingLevelSlider"
import { HomeStudioPills } from "@/components/home/HomeStudioPills"
import { HomeMeridianTile } from "@/components/home/HomeMeridianTile"
import { HomeVideosMenu } from "@/components/home/HomeVideosMenu"
import { ResizeHandle } from "@/components/home/ResizeHandle"
import { SelfBehavioralProfile } from "@/components/home/SelfBehavioralProfile"
import MyGapsSection from "@/components/user/development/MyGapsSection"
import MyLearningSection from "@/components/user/development/MyLearningSection"
import MyMilestonesSection from "@/components/user/development/MyMilestonesSection"
import HomePrismIndex from "@/components/home/HomePrismIndex"
import MyReviewsSection from "@/components/user/development/MyReviewsSection"
import { VIDEOS, VIDEO_TITLE_KEYS } from "@/pages/user/home/homeContent"
import {
  HEIGHT_MAX,
  HEIGHT_MIN,
  SPLIT_MAX,
  SPLIT_MIN,
  useWorkspaceTileSizes,
} from "@/pages/user/home/useWorkspaceTileSizes"

/** The tab groups a self view has — see the file note for the ones it lacks. */
type SelfGroup = "profile" | "goals-roadmap" | "gaps-learning"

const SELF_GROUPS: readonly SelfGroup[] = ["profile", "goals-roadmap", "gaps-learning"]

function initials(name: string): string {
  return name.trim().split(/\s+/).map((p) => p[0]).join("").slice(0, 2).toUpperCase()
}

export default function HomeWorkspace(): JSX.Element {
  // Same skin resolution as the Studio page (no explicit variant).
  const v2 = resolveDevV2()
  return (
    <UserLayout>
      <DevSkinProvider v2={v2}>
        <DevPageFrame panelClassName="pt-2 md:pt-3">
          <HomeWorkspaceBody />
        </DevPageFrame>
      </DevSkinProvider>
    </UserLayout>
  )
}

function HomeWorkspaceBody(): JSX.Element {
  const sk = useDevSkin()
  const { t } = useTranslation("accountUi")
  const { t: td } = useTranslation("dashboard")
  const { t: tu } = useTranslation("userPages")
  const { t: tm } = useTranslation("managerPages")
  const { user } = useAuth()
  const [group, setGroup] = useState<SelfGroup>("profile")
  // HOME-8: the two tiles' width split and shared height, viewer-adjustable.
  const sizes = useWorkspaceTileSizes()
  const rowRef = useRef<HTMLDivElement>(null)
  const percentPerPixel = useCallback(() => {
    const width = rowRef.current?.getBoundingClientRect().width ?? 0
    return width > 0 ? 100 / width : 0
  }, [])
  const pixelPerPixel = useCallback(() => 1, [])

  const name = user?.fullName || user?.name || user?.email || ""
  const firstName =
    user?.fullName?.split(" ")[0] ?? user?.name?.split(" ")[0] ?? tu("homeV2.fallbackName", "there")

  const videos = useMemo(
    () => VIDEOS.map((v) => ({ ...v, title: tu(VIDEO_TITLE_KEYS[v.id], v.title) })),
    [tu],
  )

  const groupLabel: Record<SelfGroup, string> = {
    profile: tm("memberDevelopmentWorkspace.groupProfile", { defaultValue: "Profile" }),
    "goals-roadmap": tm("memberDevelopmentWorkspace.groupGoalsRoadmap", { defaultValue: "Goals & Roadmap" }),
    "gaps-learning": tm("memberDevelopmentWorkspace.groupGapsLearning", { defaultValue: "Gaps & Learning" }),
  }

  // Each group's sections, in render order. Only the open group mounts (Radix
  // unmounts inactive tab content), so only its `/me/*` reads run.
  const groupBody: Record<SelfGroup, ReactNode> = {
    profile: (
      <>
        {/* The heading sits above the tile row (HOME-8 top alignment). */}
        <section aria-labelledby="home-ws-behavioral-heading" data-testid="home-workspace-behavioral">
          <SelfBehavioralProfile name={name} />
        </section>
        <HomePrismIndex />
      </>
    ),
    "goals-roadmap": (
      <>
        <MyMilestonesSection />
        <MyReviewsSection />
      </>
    ),
    "gaps-learning": (
      <>
        <MyGapsSection />
        <MyLearningSection />
      </>
    ),
  }

  return (
    <div className="-mt-1 space-y-3 md:-mt-3" data-testid="home-workspace">
      {/* Persistent header — the Studio header's layout, self content. */}
      <header data-testid="home-workspace-header" className={cn("border bg-white p-4", sk.radius, sk.border200)}>
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="flex items-start gap-3">
            <Avatar className="h-12 w-12">
              <AvatarFallback className={cn("bg-gradient-to-br font-bold text-white", sk.avatarGradient)}>
                {initials(name || firstName)}
              </AvatarFallback>
            </Avatar>
            <div className="min-w-0">
              <h1 className={cn("text-lg font-semibold", sk.heading)}>
                {td("homeV2.welcomePrefix", { defaultValue: "Welcome" })} {firstName}
                {" — "}
                <span className={sk.text500}>
                  {td("homeV2.whatToday", { defaultValue: "What are we working on today?" })}
                </span>
              </h1>
              <p className={cn("text-xs", sk.text500)}>
                {t("homeWorkspace.subtitle", { defaultValue: "Your development workspace" })}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <HomeVideosMenu videos={videos} />
          </div>
        </div>

        {/* HS-1: ONE tile — the five profile pills (HOME-1) under the greeting,
            then the Studio pills as one full-width row (HOME-8; wraps below lg). */}
        <ProfilePills className="mt-4" />
        <hr className={cn("my-3 border-t", sk.border200)} data-testid="home-workspace-tile-divider" />
        <HomeStudioPills variant="row" />
      </header>

      {/* Tabs and the left tile's heading sit ABOVE the tile row, so the
          left tile and the Meridian tile start on the same line. */}
      <Tabs value={group} onValueChange={(v) => setGroup(v as SelfGroup)}>
        <div className="space-y-2" data-testid="home-workspace-tabs-bar">
          <TabsList className="flex w-full flex-wrap justify-start lg:w-auto lg:inline-flex">
            {SELF_GROUPS.map((g) => (
              <TabsTrigger key={g} value={g} data-testid={`home-workspace-tab-${g}`}>
                {groupLabel[g]}
              </TabsTrigger>
            ))}
          </TabsList>
          {group === "profile" ? (
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
              <h2 id="home-ws-behavioral-heading" className={cn("text-base font-semibold", sk.heading)}>
                {t("homeWorkspace.behavioralProfile", { defaultValue: "Behavioral Profile" })}
              </h2>
              {/* D-15: renders nothing unless the server says the feature is on. */}
              <ReadingLevelSlider layout="inline" />
            </div>
          ) : null}
        </div>

        <div
          ref={rowRef}
          data-testid="home-workspace-tile-row"
          className="mt-3 flex flex-col gap-4 lg:flex-row lg:gap-0"
          style={
            {
              "--home-left": `${sizes.split}%`,
              "--home-tile-h": `${sizes.height}px`,
            } as CSSProperties
          }
        >
          {/* Left tile: the open tab's content, scrolling inside its box. */}
          <div
            data-testid="home-workspace-left-tile"
            className="min-w-0 lg:h-[var(--home-tile-h)] lg:w-[var(--home-left)] lg:shrink-0 lg:overflow-y-auto lg:pr-1"
          >
            {SELF_GROUPS.map((g) => (
              <TabsContent key={g} value={g} className="mt-0 space-y-6" data-testid={`home-workspace-group-${g}`}>
                {groupBody[g]}
              </TabsContent>
            ))}
          </div>

          <ResizeHandle
            orientation="vertical"
            data-testid="home-workspace-resize-width"
            className="hidden lg:flex"
            value={sizes.split}
            min={SPLIT_MIN}
            max={SPLIT_MAX}
            step={2}
            label={t("homeWorkspace.resizeWidth", {
              defaultValue: "Resize the profile and Meridian panels",
            })}
            onChange={sizes.setSplit}
            onReset={sizes.resetSplit}
            valuePerPixel={percentPerPixel}
          />

          {/* Self-scoped Meridian rail, same top edge as the left tile. */}
          <aside data-testid="meridian-rail" className="min-w-0 lg:flex-1">
            <div className="h-[560px] lg:h-[var(--home-tile-h)]">
              <HomeMeridianTile />
            </div>
          </aside>
        </div>

        <ResizeHandle
          orientation="horizontal"
          data-testid="home-workspace-resize-height"
          className="mt-1 hidden lg:flex"
          value={sizes.height}
          min={HEIGHT_MIN}
          max={HEIGHT_MAX}
          step={20}
          label={t("homeWorkspace.resizeHeight", { defaultValue: "Resize the panels' height" })}
          onChange={sizes.setHeight}
          onReset={sizes.resetHeight}
          valuePerPixel={pixelPerPixel}
        />
      </Tabs>
    </div>
  )
}
