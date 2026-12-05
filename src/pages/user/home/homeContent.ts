import { Sparkles, UserRoundSearch } from "lucide-react"
import { ROUTES } from "@/constants/routes"
import { WORKSPACE_GUIDE_VIDEO_URL } from "@/constants/guideVideos"
import type { DashboardVideo } from "@/components/dashboard/v2/WatchVideoCard"
import type { WelcomeBackQuickAction } from "@/components/dashboard/v2/WelcomeBackTile"

/**
 * Home content shared by both Home layouts (HOME-5, Dec 2026 Home Workspace).
 *
 * Moved verbatim out of `HomeV2.tsx` so the Workspace layout (`HomeWorkspace`)
 * can read the same film list and the same Self-Portrait definition without
 * importing the page that selects it (which would be a cycle). Nothing here
 * changed in the move; today's Home renders exactly as it did.
 */

// Video titles are resolved at render (hooks cannot run at module level): id -> translation key.
export const VIDEO_TITLE_KEYS: Record<string, string> = {
  "workspace-guide": "homeV2.videoWorkspaceGuide",
  "prism-survey": "homeV2.videoPrismSurvey",
  "goals-studio": "homeV2.videoGoalsStudio",
  "interview-studio": "homeV2.videoInterviewStudio",
  "career-studio": "homeV2.videoCareerStudio",
  "team-development-studio": "homeV2.videoTeamDevelopmentStudio",
  "bio-capture-studio": "homeV2.videoBioCaptureStudio",
  "knowledge-capture-studio": "homeV2.videoKnowledgeCaptureStudio",
}

/**
 * The Videos dropdown. PRISM Survey — Introduction is kept; the other four were
 * replaced on 2026-10-02 (request) by the studio tours, all durable objects on
 * the public demo bucket. The films they replaced are still in that bucket.
 * Bio Capture Studio and Knowledge Capture Studio were added after them the
 * same day (request).
 */
export const VIDEOS: DashboardVideo[] = [
  {
    // Moved here from the app header's "Watch: My Workspace guide" pill
    // (request); the header no longer shows it on Home.
    id: "workspace-guide",
    title: "My Workspace guide",
    src: WORKSPACE_GUIDE_VIDEO_URL,
  },
  {
    id: "prism-survey",
    title: "PRISM Survey — Introduction",
    src: "https://dj7od5nj42063.cloudfront.net/demo/PRISM_Survey_Intro.mp4",
  },
  {
    id: "goals-studio",
    title: "Goals Studio",
    src: "https://ig-demo-public-videos.s3.amazonaws.com/Goals_studio.mp4",
  },
  {
    id: "interview-studio",
    title: "Interview Studio",
    src: "https://ig-demo-public-videos.s3.amazonaws.com/IG_Interview_Studio.mp4",
  },
  {
    id: "career-studio",
    title: "Career Studio",
    src: "https://ig-demo-public-videos.s3.amazonaws.com/IG_Career_Studio.mp4",
  },
  {
    id: "team-development-studio",
    title: "Team Development Studio",
    src: "https://ig-demo-public-videos.s3.amazonaws.com/IG_Team_Development_Studio.mp4",
  },
  {
    id: "bio-capture-studio",
    title: "Bio Capture Studio",
    src: "https://ig-demo-public-videos.s3.amazonaws.com/IG_Bio_Capture_Studio.mp4",
  },
  {
    // Titled as requested; the studio's own name is Knowledge Continuity.
    id: "knowledge-capture-studio",
    title: "Knowledge Capture Studio",
    src: "https://ig-demo-public-videos.s3.amazonaws.com/IG_Knowledge_Continuity.mp4",
  },
];

// Quick-action links under the completion gauge. Each belongs to an
// entitlement-gated vertical, so each is resolved against the user's
// enabled_verticals before it renders as a live link.
export const QUICK_ACTIONS: {
  key: string;
  labelKey: string;
  defaultLabel: string;
  to: string;
  /** The entitlement that gates USE. `null` = base product, never locked. */
  vertical: string | null;
  icon: WelcomeBackQuickAction["icon"];
}[] = [
  {
    key: "self-portrait",
    labelKey: "homeV2.quickSelfPortrait",
    defaultLabel: "Self-Portrait",
    to: ROUTES.LUMEN.SELF_PORTRAIT,
    vertical: "lumen",
    icon: UserRoundSearch,
  },
  {
    key: "moments",
    labelKey: "homeV2.quickTodaysPrep",
    defaultLabel: "Prep Me",
    to: ROUTES.LUMEN.MOMENTS,
    vertical: "lumen",
    icon: Sparkles,
  },
  // Goals Studio and My development were removed from this row (request,
  // 2026-11-23). Both stay one click away in the sidebar ("Goals Studio",
  // "My development"), which is where `getUserNavItems` already lists them.
];
