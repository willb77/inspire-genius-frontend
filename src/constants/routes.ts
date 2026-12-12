export const ROUTES = {
  LOGIN: "/login",
  SIGNUP: "/signup",
  OTP: "/otp",
  RESET: "/reset-password",
  HOME: "/home",
  /** Permanent escape hatch — always renders the original Home regardless of the new_user_surfaces flag. */
  HOME_CLASSIC: "/home/classic",
  DASHBOARD: "/dashboard",
  COACHES: "/coaches",
  DOCUMENTS: "/documents",
  INTERVIEW_PRACTICE: "/interview-practice",
  /** Public per-occupation Interview Practice role guides (index + `/interview-practice/:slug`). */
  INTERVIEW_PRACTICE_ROLES: "/interview-practice/roles",
  /** N-8 — public viewer of a shared Career Pathways Profile (token in the fragment). */
  CAREER_PATHWAYS_VIEW: "/career-pathways/view",
  /** IN-2c — public "Register your interest" form (no sign-in). */
  JOIN: "/join",
  /** Public list of upcoming events, linked from /join. Lists Intake webinars flagged public in Administration. */
  EVENTS: "/events",
  /** Surveys — build questionnaires and select one to take (browser-local). */
  SURVEYS: "/surveys",
  PROFILE: "/profile",
  USER: {
    PROFILE: "/profile",
  },
  SETTINGS: "/settings",
  SETTINGS_PRIVACY: "/settings/privacy",
  HELP: "/help",
  SUPPORT: "/support",
  FEEDBACK: "/feedback",
  ANALYTICS: "/analytics",
  MERIDIAN_CHAT: "/meridian/chat",
  /** Bio Capture — the Chronicle life-narrative surface. */
  BIO_CAPTURE: "/bio",
  PRISM_ASSESSMENT: "/prism-assessment",
  /** PI-4 S7 — claim a practitioner invite after sign-in; any signed-in role. */
  WELCOME_PRACTITIONER: "/welcome/practitioner",
  /**
   * Goals Studio — the person's own goals surface (Goals offering, Phase 3;
   * renamed from "Summit" on 2026-09-04 by request, the Summit agent kept).
   * Ungated and open to every role (D8): base product, not a vertical, and
   * listed under Tools for the coach roles. BASE is the goal list; the rest
   * are the studio's sections. The old /summit/* paths were retired with the
   * rename — nothing links to them and no email ever did.
   */
  MY_GOALS: {
    BASE: "/my/goals",
    OVERVIEW: "/my/goals/overview",
    DISCOVERY: "/my/goals/discovery",
    INTERVIEW: "/my/goals/interview",
    SHARING: "/my/goals/sharing",
    COACHES: "/my/goals/coaches",
    COMING_SOON: "/my/goals/coming-soon",
    /** Feeds Phase 3 — a goal's roadmap toward the role it targets. */
    ROADMAP: (goalId: string) => `/my/goals/${encodeURIComponent(goalId)}/roadmap`,
  },
  /**
   * My development (TDS-4c) — the member's own view of the rows a coach sees
   * about them in the Team Development Studio.
   *
   * In the `/my/*` namespace beside MY_GOALS deliberately: both are "this is
   * mine", both are open to every signed-in role, and neither carries a role
   * prefix — `ProtectedRoute` gates role-prefixed paths only, so a `/manager/*`
   * spelling would bounce the `user` account the page exists for.
   */
  MY_DEVELOPMENT: "/my/development",
  /** Résumé Writer — the person's own résumé (2026-10-19). Same `/my/*` rule as above. */
  MY_RESUME: "/my/resume",
  /**
   * My Profile (HOME-2, Dec 2026 Home Workspace) — the five profile pills on a
   * page of their own. Same `/my/*` rule as above. NOT `PROFILE` ("/profile"),
   * which is the account-details page and is unchanged.
   */
  MY_PROFILE: "/my/profile",
  /**
   * My Roadmap — the "Employment and Education" page (HOME-3, Dec 2026 Home
   * Workspace plan §9). A pill row into Career & Education Discovery and
   * Careers and Jobs, plus the Job Fit coach as a tile. Same `/my/*` rule as
   * above. Not in any menu yet; the menu cut-over is its own package.
   */
  MY_ROADMAP: "/my/roadmap",
  /**
   * PRISM exam for a granted user — manager or above with a grant (2026-10-27).
   * Outside `/super-admin` so those roles can reach it; the server decides access.
   */
  PRISM_EXAM: "/prism-exam",
  /** @deprecated Wave 2 Lane 2.A (P7.1) — moved under super-admin as `SUPER_ADMIN.AGENT_TRACE_CONSOLE`. The old path now redirects to the new one. */
  DIAGNOSTIC_CHAT: "/diagnostic-chat",
  SUPER_ADMIN: {
    BASE: "/super-admin",
    DASHBOARD: "/super-admin/dashboard",
    ORGANIZATIONS: "/super-admin/organizations",
    ORGANIZATION_ACTIVITY: "/super-admin/organizations/:id/activity",
    USERS: "/super-admin/users",
    USER_MEMORY: "/super-admin/users/:userId/memory",
    SETTINGS: "/super-admin/settings",
    RLHF_TRAINING: "/super-admin/rlhf-training",
    /** @deprecated Wave 2 Lane 2.B (P2.1 / D3) — redirects to MentorManagement → Prompt tab. */
    PROMPT_BUILDER: "/super-admin/prompt-builder",
    ANALYTICS: "/super-admin/analytics",
    /** @deprecated Wave 2 Lane 2.B (P2.3 / D7) — redirects to MentorManagement → Voice tab. */
    VOICE_SETTINGS: "/super-admin/voice-settings",
    PROCESS_BUILDER: "/super-admin/process-builder",
    AGENT_TRAINER: "/super-admin/agent-trainer",
    AGENT_TRAINER_ADMIN_TEMPLATES: "/super-admin/agent-trainer/admin-templates",
    BULK_IMPORT: "/super-admin/bulk-import",
    OBSERVABILITY: "/super-admin/observability",
    /** @deprecated Wave 2 Lane 2.B (P2.2 / D4) — redirects to MentorManagement → Protocol tab. */
    INTERACTION_PROTOCOL: "/super-admin/interaction-protocol",
    MENTOR_MANAGEMENT: "/super-admin/mentor-management",
    COST_ANALYSIS: "/super-admin/cost-analysis",
    KNOWLEDGE_BASE: "/super-admin/knowledge-base",
    KNOWLEDGE_BASE_CULTURAL: "/super-admin/knowledge-base?domain=cultural",
    /** @deprecated Wave 0.E (P5.1) — redirects to `KNOWLEDGE_BASE` with `?domain=cultural`. Prefer `KNOWLEDGE_BASE_CULTURAL`. */
    CULTURAL_CONTENT: "/super-admin/cultural-content",
    PRISM_MANAGEMENT: "/super-admin/prism-management",
    PRISM_CSV_CONVERTER: "/super-admin/prism-csv-converter",
    PRISM_ACCURACY_SCORER: "/super-admin/prism-accuracy-scorer",
    /** Practitioner handbook exam: run it against the tier, score it, keep every run. */
    PRISM_EXAM: "/super-admin/prism-exam",
    /** Practitioner PRISM registry: identifiers per practitioner, and client assignment (PC-1a). */
    PRACTITIONER_REGISTRY: "/super-admin/practitioner-registry",
    /** Administration → Intake (IN-3): public-form registrations and webinar sessions. */
    INTAKE: "/super-admin/intake",
    CHARACTER_LAB: "/super-admin/character-lab",
    PRIVACY_COMPLIANCE: "/super-admin/privacy-compliance",
    /** Administration → Cohort Read-out (N-3): any organisation's read-out, picked by the super-admin. */
    COHORT_READOUT: "/super-admin/cohort-readout",
    /** Administration → Client Sign-Up: the CRM pipeline, SOWs and invoicing hand-off. */
    CLIENT_SIGNUP: "/super-admin/client-signup",
    CLIENT_SIGNUP_ENGAGEMENT: "/super-admin/client-signup/:engagementId",
    /** Administration → Curriculum (CUR-2): schools, catalog years, programs, courses. Super-admin only (E2). */
    CURRICULUM: "/super-admin/curriculum",
    CURRICULUM_CATALOG: "/super-admin/curriculum/catalogs/:catalogId",
    SUPPORT_MANAGEMENT: "/super-admin/support",
    SUPPORT_TICKET: "/super-admin/support/:ticketId",
    /** Help & Support → Claude Code tab (CC.3). Static, so it outranks `:ticketId`. Shown only when the console grants access. */
    SUPPORT_CLAUDE_CODE: "/super-admin/support/claude-code",
    RESEARCH: "/super-admin/research",
    EXPLAINABILITY: "/super-admin/explainability",
    DEV_TRAFFIC_REPORT: "/super-admin/dev-traffic-report",
    EXPLAINABILITY_CONVERSATION: "/super-admin/explainability/c/:sessionId",
    EXPLAINABILITY_TURN: "/super-admin/explainability/c/:sessionId/t/:turnId",
    /** Wave 2 Lane 2.A (P7.1) — formerly top-level `/diagnostic-chat`; renamed and moved under super-admin. */
    AGENT_TRACE_CONSOLE: "/super-admin/agent-trace-console",
    /** Platform alert broadcasting — allowlist-gated (owner: willb77@3pp.com). */
    BROADCAST_ALERT: "/super-admin/broadcast-alert",
    /**
     * Launcher for the standalone Asset Library tool (hosted on S3 at a durable
     * URL). This route is the launcher page, not the library itself — it hands
     * the tool a verified super-admin session so the confidential tier unlocks.
     */
    ASSET_LIBRARY: "/super-admin/asset-library",
    /** Launcher for the DocHub document-search page (dev only; hidden where VITE_DOCHUB_SEARCH_URL is unset). */
    DOCUMENT_SEARCH: "/super-admin/document-search",
    /** Interview Studio — custom / topic-generated scored interview. */
    INTERVIEW_STUDIO: "/super-admin/interview-studio",
    /**
     * Live Interview — the fixed STAR-bank scored interview of a candidate.
     * Added 2026-08-12; manager and practitioner already had one, super-admin
     * did not, so the Tools menu had no super-admin target to link to.
     */
    INTERVIEW_LIVE: "/super-admin/interview-live",
    /** Talent Studio Overview (TS-2): the stages of the group on one page. Links only, no data. */
    TALENT_STUDIO: "/super-admin/talent-studio",
  },
  MANAGER: {
    BASE: "/manager",
    DASHBOARD: "/manager/dashboard",
    TEAM: "/manager/team",
    HIRING: "/manager/hiring",
    CANDIDATES: "/manager/candidates",
    INTERVIEWS: "/manager/interviews",
    JOB_DNA: "/manager/job-dna",
    TRAINING: "/manager/training",
    CAREER_MGMT: "/manager/career-mgmt",
    TEAM_BUILDING: "/manager/team-building",
    LEADERSHIP: "/manager/leadership",
    PRISM_TEAM: "/manager/prism-team",
    /** Student Oversight (Phase 1) — direct reports, gated by each student's
     *  own consent. Distinct from TEAM: that roster shows everyone with their
     *  PRISM colour unconditionally, this one shows only what a student has
     *  agreed to share and says "Not shared" everywhere else. */
    STUDENTS: "/manager/students",
    ANALYTICS: "/manager/analytics",
    BULK_IMPORT: "/manager/bulk-import",
    /** Approval queue for self-declared organisation membership.
     *  Approving writes the requester's tenant key, so this is an
     *  access grant rather than an inbox. */
    JOIN_REQUESTS: "/manager/join-requests",
    /** Batch session scheduler over the manager's direct reports. Reuses the
     *  coach schedule endpoints (/v1/agents/coach/schedule*) — one scheduler,
     *  two rosters. */
    SCHEDULE: "/manager/schedule",
    SETTINGS: "/manager/settings",
    JOB_BLUEPRINT: "/manager/job-blueprint",
    INTERVIEW_PREP: "/manager/interview-prep",
    /** Live Scored Candidate Interview — Phase 3. The candidate is NOT the signed-in user. */
    INTERVIEW_LIVE: "/manager/interview-live",
    /** Interview Studio — custom / topic-generated scored interview (career discovery, values, etc.). */
    INTERVIEW_STUDIO: "/manager/interview-studio",
    /** Talent Studio Overview (TS-2): the stages of the group on one page. Links only, no data. */
    TALENT_STUDIO: "/manager/talent-studio",
    /** Team fit (TS-4a): the matches team members have shared, read-only. Scores nobody. */
    TEAM_FIT: "/manager/team-fit",
    /** Character Lab — fictional PRISM profiles; no CSV export or import for this role. */
    CHARACTER_LAB: "/manager/character-lab",
    TEAM_COMPOSITION: "/manager/team-composition",
    // Team Development Studio (behind VITE_FEATURE_TEAM_DEVELOPMENT)
    DEVELOPMENT: "/manager/development",
    DEVELOPMENT_MEMBER: "/manager/development/:memberId",
    /** CX-6 — one student's career exploration exercise, for their counselor.
     *  The server decides who may see the student (their `development` grant
     *  AND a counselor relationship); behind the `career_exercise` switch. */
    CAREER_EXERCISE_STUDENT: "/manager/career-exercise/:studentId",
  },
  COMPANY_ADMIN: {
    BASE: "/company-admin",
    DASHBOARD: "/company-admin/dashboard",
    USERS: "/company-admin/users",
    ORGANIZATION: "/company-admin/organization",
    COSTS: "/company-admin/costs",
    PRISM_OVERVIEW: "/company-admin/prism-overview",
    ANALYTICS: "/company-admin/analytics",
    SETTINGS: "/company-admin/settings",
    BULK_IMPORT: "/company-admin/bulk-import",
    OBSERVABILITY: "/company-admin/observability",
    CULTURE: "/company-admin/culture",
    COHORT_READOUT: "/company-admin/cohort-readout",
  },
  PRACTITIONER: {
    BASE: "/practitioner",
    // Phase 2 (Practitioner page wireframes) — Home is the new landing surface
    // (My Workspace tile theme) and the practitioner Meridian chat is a
    // duplicate of the user "Chat with Meridian". Schedule + Meeting are
    // clickable placeholders for later phases.
    HOME: "/practitioner/home",
    MERIDIAN_CHAT: "/practitioner/meridian-chat",
    SCHEDULE: "/practitioner/schedule",
    MEETING: "/practitioner/meeting",
    DASHBOARD: "/practitioner/dashboard",
    CLIENTS: "/practitioner/clients",
    CLIENT_DETAIL: "/practitioner/clients/:clientId",
    PRISM_CLIENTS: "/practitioner/prism-clients",
    /** PI-2 — "My PRISM practice": the practitioner's own code + PRISM ids. */
    PRACTICE: "/practitioner/practice",
    ANALYTICS: "/practitioner/analytics",
    SETTINGS: "/practitioner/settings",
    // Wave 4 Lane 4.D (P7.2) — task-agent forms mirrored from manager.
    JOB_BLUEPRINT: "/practitioner/job-blueprint",
    /** Team Development Studio for practitioners.
     *  A SEPARATE path from MANAGER.DEVELOPMENT on purpose: ProtectedRoute
     *  gates by path prefix and `practitioner` has no `/manager` prefix in
     *  ROLE_PERMISSIONS, so a practitioner nav item pointing at
     *  /manager/development would silently redirect them home — a menu entry
     *  that looks live and goes nowhere. */
    DEVELOPMENT: "/practitioner/development",
    DEVELOPMENT_MEMBER: "/practitioner/development/:memberId",
    INTERVIEW_PREP: "/practitioner/interview-prep",
    /** Live Scored Candidate Interview — Phase 3. The candidate is NOT the signed-in user. */
    INTERVIEW_LIVE: "/practitioner/interview-live",
    /** Interview Studio — custom / topic-generated scored interview. */
    INTERVIEW_STUDIO: "/practitioner/interview-studio",
    /** Talent Studio Overview (TS-2): the stages of the group on one page. Links only, no data. */
    TALENT_STUDIO: "/practitioner/talent-studio",
    /** Team fit (TS-4a): the matches team members have shared, read-only. Scores nobody. */
    TEAM_FIT: "/practitioner/team-fit",
    /** Character Lab — fictional PRISM profiles; no CSV export or import for this role. */
    CHARACTER_LAB: "/practitioner/character-lab",
    TEAM_COMPOSITION: "/practitioner/team-composition",
    /** CX-6 — one student's career exploration exercise, for their counselor.
     *  Same view and same server rule as MANAGER.CAREER_EXERCISE_STUDENT. */
    CAREER_EXERCISE_STUDENT: "/practitioner/career-exercise/:studentId",
  },
  DISTRIBUTOR: {
    BASE: "/distributor",
    DASHBOARD: "/distributor/dashboard",
    NETWORK: "/distributor/network",
    PRACTITIONERS: "/distributor/practitioners",
    CREDITS: "/distributor/credits",
    TERRITORY: "/distributor/territory",
    ANALYTICS: "/distributor/analytics",
    SETTINGS: "/distributor/settings",
  },
  // GRANT financial-aid vertical (flag-gated by user_preferences.enabled_verticals)
  GRANT: {
    BASE: "/vertical/grant",
    DASHBOARD: "/vertical/grant/dashboard",
    PROFILE: "/vertical/grant/profile",
    FEDERAL: "/vertical/grant/federal",
    SCHOLARSHIPS: "/vertical/grant/scholarships",
    INSTITUTIONS: "/vertical/grant/institutions",
    APPLICATIONS: "/vertical/grant/applications",
    COMPARE: "/vertical/grant/compare",
    LOANS: "/vertical/grant/loans",
    PLAN: "/vertical/grant/plan",
    // Coach surface — a practitioner/coach/super-admin managing a student roster.
    COACH_STUDENTS: "/vertical/grant/coach/students",
    /** Route pattern for the per-student intake (matched by <Route path>). */
    COACH_STUDENT_INTAKE: "/vertical/grant/coach/students/:studentId",
    /** Build the per-student intake path for a concrete student id. */
    coachStudentIntake: (studentId: string) =>
      `/vertical/grant/coach/students/${studentId}`,
  },
  // Job DNA / Job Blueprint authoring vertical
  // (flag-gated by user_preferences.enabled_verticals: "job-blueprint").
  JOB_DNA: {
    BASE: "/vertical/job-blueprint",
    DASHBOARD: "/vertical/job-blueprint/dashboard",
    AUTHORING: "/vertical/job-blueprint/authoring",
    /** Route pattern for a single Job DNA detail (matched by <Route path>). */
    DNA_DETAIL: "/vertical/job-blueprint/dna/:id",
    /** Build the detail path for a concrete Job DNA id. */
    dnaDetail: (id: string) => `/vertical/job-blueprint/dna/${id}`,
    CANDIDATES: "/vertical/job-blueprint/candidates",
    /** Route pattern for one candidate (blind code, fit, insights, scorecard). */
    CANDIDATE_DETAIL: "/vertical/job-blueprint/candidates/:candidateId",
    /** Build the detail path for a concrete candidate id. */
    candidateDetail: (id: string) => `/vertical/job-blueprint/candidates/${id}`,
    PIPELINE: "/vertical/job-blueprint/pipeline",
    SCORECARDS: "/vertical/job-blueprint/scorecards",
    ANALYTICS: "/vertical/job-blueprint/analytics",
    /** Decision path (server-switch gated): cases, intake and the decision record. */
    DECISION_PATH: "/vertical/job-blueprint/decision-path",
    DECISION_PATH_RULE_SETS: "/vertical/job-blueprint/decision-path/rule-sets",
    DECISION_PATH_CASE: "/vertical/job-blueprint/decision-path/cases/:caseId",
    decisionPathCase: (id: string) => `/vertical/job-blueprint/decision-path/cases/${id}`,
  },
  // The Honor Foundation — Coach Workbench vertical
  // (entitlement-gated by enabled_verticals: "honor").
  HONOR: {
    BASE: "/vertical/honor",
    DASHBOARD: "/vertical/honor/dashboard",
    CASELOAD: "/vertical/honor/caseload",
    ONBOARD: "/vertical/honor/onboard",
    EVALUATE: "/vertical/honor/evaluate",
    RESUME: "/vertical/honor/resume",
    ACTIVITY: "/vertical/honor/activity",
    SCHEDULE: "/vertical/honor/schedule",
    ADMINISTRATION: "/vertical/honor/administration",
    /** Member workspace base — redirects to the first assigned member. */
    MEMBER: "/vertical/honor/member",
    /** Route pattern for a member workspace (matched by <Route path>). */
    MEMBER_DETAIL: "/vertical/honor/member/:memberId",
    /** Build the member-workspace path for a concrete member id. */
    memberWorkspace: (memberId: string) =>
      `/vertical/honor/member/${memberId}`,
  },
  // Job-Fit vertical — person-side profile↔role matching
  // (entitlement-gated by enabled_verticals: "job-fit").
  JOB_FIT: {
    BASE: "/vertical/job-fit",
    MATCHES: "/vertical/job-fit/matches",
    GAPS: "/vertical/job-fit/gaps",
    PATHWAY: "/vertical/job-fit/pathway",
    /** N-8 — the candidate's own Career Pathways Profile (dark behind the server switch). */
    PROFILE: "/vertical/job-fit/profile",
    BLUEPRINT: "/vertical/job-fit/blueprint",
    COACH: "/vertical/job-fit/coach",
    /** Neutral D7 target service consumer — preview the target for a pasted JD. */
    TARGET: "/vertical/job-fit/target",
    /** Route pattern for a single role's fit detail (matched by <Route path>). */
    DETAIL: "/vertical/job-fit/fit/:jobId",
    /** Build the fit-detail path for a concrete role id. */
    detail: (jobId: string) => `/vertical/job-fit/fit/${jobId}`,
    /** Route pattern for one saved / recorded fit report (JS-3 history). */
    HISTORY: "/vertical/job-fit/history/:snapshotId",
    /** Build the path that reopens one fit report. */
    history: (snapshotId: string) => `/vertical/job-fit/history/${snapshotId}`,
  },
  // Knowledge Continuity vertical (flag-gated by user_preferences.enabled_verticals)
  KNOWLEDGE_CONTINUITY: {
    BASE: "/vertical/knowledge-continuity",
    DASHBOARD: "/vertical/knowledge-continuity/dashboard",
    BLUEPRINT: "/vertical/knowledge-continuity/blueprint",
    CAPTURE: "/vertical/knowledge-continuity/capture",
    REVIEW: "/vertical/knowledge-continuity/review",
    CURRICULUM: "/vertical/knowledge-continuity/curriculum",
  },
  // Lumen — B2C personal diagnostics + just-in-time coaching
  // (entitlement-gated by enabled_verticals: "lumen"). Self-Portrait and
  // Moments routes land with their surfaces.
  LUMEN: {
    BASE: "/vertical/lumen",
    DASHBOARD: "/vertical/lumen/dashboard",
    SELF_PORTRAIT: "/vertical/lumen/self-portrait",
    MOMENTS: "/vertical/lumen/moments",
    // COACHING removed 2026-08-12 — page, hook and question bank deleted. The
    // path itself still resolves in routes.tsx, but only as a redirect to the
    // dashboard for old bookmarks, so there is nothing here to link to.
    SETTINGS: "/vertical/lumen/settings",
    ONBOARDING: "/vertical/lumen/onboarding",
  },
  // Direction Setting — the guided path from jobless to employed
  // (entitlement-gated by enabled_verticals: "direction-setting"). The journey
  // map is the home surface; every other route is one stage of it, reachable
  // from the map or directly, because the journey is resumed over weeks and
  // nobody re-walks it from the top.
  DIRECTION_SETTING: {
    BASE: "/vertical/direction-setting",
    JOURNEY: "/vertical/direction-setting/journey",
    ESTABLISH: "/vertical/direction-setting/establish",
    PORTRAIT: "/vertical/direction-setting/portrait",
    CAREERS: "/vertical/direction-setting/careers",
    SALARY: "/vertical/direction-setting/salary",
    GOALS: "/vertical/direction-setting/goals",
    ALIGNMENT: "/vertical/direction-setting/alignment",
    MATCHES: "/vertical/direction-setting/matches",
    PLAN: "/vertical/direction-setting/plan",
    INTERVIEW: "/vertical/direction-setting/interview",
    REHEARSE: "/vertical/direction-setting/rehearse",
  },
  // Career & Education Discovery (DISC-1) — for someone choosing a career and
  // the education to reach it. Gated by the `career-discovery` entitlement
  // (VerticalShell) AND a server-side switch; the journey map is home.
  CAREER_DISCOVERY: {
    BASE: "/vertical/career-discovery",
    JOURNEY: "/vertical/career-discovery/journey",
    ABOUT: "/vertical/career-discovery/about",
    WHO: "/vertical/career-discovery/who",
    CAREERS: "/vertical/career-discovery/careers",
    PAYS: "/vertical/career-discovery/pays",
    GOALS: "/vertical/career-discovery/goals",
    ALIGNMENT: "/vertical/career-discovery/alignment",
    EDUCATION: "/vertical/career-discovery/education",
    COST: "/vertical/career-discovery/cost",
    PLAN: "/vertical/career-discovery/plan",
    DEGREE_PLAN: "/vertical/career-discovery/degree-plan",
    // CX-5: the student's career exploration exercise. Behind the server's
    // `career_exercise` switch (off = redirected to BASE), not DiscoveryShell's.
    EXERCISE: "/vertical/career-discovery/exercise",
  },
  ONBOARDING: {
    ONE: "/onboarding/one",
    TWO: "/onboarding/two",
    THREE: "/onboarding/three",
    FOUR: "/onboarding/four",
    FIVE: "/onboarding/five",
    WIZARD: "/onboarding/wizard",
  },
  ONBOARDING_DETAILS: {
    ONE: "/onboarding/details/one",
    TWO: "/onboarding/details/two",
  },
} as const;

export const NEXT_STEPS = {
  VERIFY_MFA: "verify_mfa",
  CREATE_PROFILE: "create_profile",
  VERIFY_EMAIL: "verify_email",
  RESEND_OTP: "resend_otp",
} as const;

export const ROUTES_MAGIC = {
  MAGIC_LOGIN: "/magic-login",
  MAGIC_VERIFY: "/magic-verify",
} as const;

export const ROLES = {
  USER: "user",
  MANAGER: "manager",
  COMPANY_ADMIN: "company-admin",
  PRACTITIONER: "practitioner",
  DISTRIBUTOR: "distributor",
  SUPER_ADMIN: "super-admin",
  /** @deprecated kept for backward compatibility with existing data */
  ADMIN: "admin",
  /** @deprecated kept for backward compatibility with existing data */
  MANAGER_ADMIN: "manager-admin",
} as const;

export const PATHS = {
  SUPER_ADMIN_PREFIX: "/super-admin",
  MANAGER_PREFIX: "/manager",
  COMPANY_ADMIN_PREFIX: "/company-admin",
  PRACTITIONER_PREFIX: "/practitioner",
  DISTRIBUTOR_PREFIX: "/distributor",
} as const;

export const STORAGE_KEYS = {
  USER_TOKEN: "auth_token",
  USER_EMAIL: "user_email",
  USER_OBJ: "auth_user_obj",
  USER_REFRESH_TOKEN: "auth_refresh_token",
  USER_ROLE: "auth_role",
  USER_ONBOARDING: "auth_onboarding_done",
  USER_PASSWORD: "user_password",
  USER_SESSION: "auth_session",
  USER_NEXT_STEP: "auth_next_step",
  UI_SIDEBAR_OPEN: "ui_sidebar_open",
  UI_NAV_SECTIONS_OPEN: "ui_nav_sections_open",
  UI_ALEX_FLOATING_OPEN: "ui_alex_floating_open",
} as const;
