import React, { Suspense } from "react";
import { SELF_SIGNUP_ENABLED } from "@/constants/selfSignup";
import { Navigate, type RouteObject } from "react-router-dom";
import ProtectedRoute from "@/components/ProtectedRoute";
import { ROUTES } from "@/constants/routes";
import LoadingSpinner from "@/components/LoadingSpinner";
import { UnknownRouteFallback } from "@/components/routing/UnknownRouteFallback";
import { isNewHomeEnabled, isNewUserSurfacesEnabled } from "@/lib/surfaceFlags";
// Eager, not lazy: the shell is the entitlement gate for a vertical route
// subtree, so it must resolve before the subtree renders rather than after.
import { VerticalShell, useVerticalAccess } from "@/verticals/core";
import { useSavedJobsEnabled } from "@/hooks/job-fit/useSavedJobs";
import MinorGate from "@/components/minors/MinorGate";
import type { MinorGateSurface } from "@/types/minorConsent";

// ── Auth pages ──────────────────────────────────────────────────────────────
const Login = React.lazy(() => import("@/pages/auth/Login"));
const SignUp = React.lazy(() => import("@/pages/auth/SignUp"));
const SignUpClosed = React.lazy(() => import("@/pages/auth/SignUpClosed"));
const ForgotPassword = React.lazy(() => import("@/pages/auth/ForgotPassword"));
const OTP = React.lazy(() => import("@/pages/auth/OTP"));
const ResetPassword = React.lazy(() => import("@/pages/auth/ResetPassword"));
const AcceptInvitation = React.lazy(() => import("@/pages/auth/AcceptInvitation"));
const SocialLogin = React.lazy(() => import("@/pages/auth/SocialLogin"));
const MagicLinkLogin = React.lazy(() => import("@/pages/auth/MagicLinkLogin"));
const MagicLinkVerify = React.lazy(() => import("@/pages/auth/MagicLinkVerify"));

// ── Legal pages ─────────────────────────────────────────────────────────────
const Terms = React.lazy(() => import("@/pages/legal/Terms"));
const CareerPathwaysView = React.lazy(() => import("@/pages/career-pathways/CareerPathwaysViewPage"));
const Privacy = React.lazy(() => import("@/pages/legal/Privacy"));
const JoinPage = React.lazy(() => import("@/pages/join/JoinPage"));
const EventsPage = React.lazy(() => import("@/pages/join/EventsPage"));

// ── Misc / Preview / Dev pages ──────────────────────────────────────────────

// ── Onboarding pages ────────────────────────────────────────────────────────
const OnboardingOne = React.lazy(() => import("@/pages/onboarding/OnboardingOne"));
const OnboardingTwo = React.lazy(() => import("@/pages/onboarding/OnboardingTwo"));
const OnboardingThree = React.lazy(() => import("@/pages/onboarding/OnboardingThree"));
const OnboardingFour = React.lazy(() => import("@/pages/onboarding/OnboardingFour"));
const OnboardingFive = React.lazy(() => import("@/pages/onboarding/OnboardingFive"));
const OnboardingDetailsOne = React.lazy(() => import("@/pages/onboarding/OnboardingDetailsOne"));
const OnboardingDetailsTwo = React.lazy(() => import("@/pages/onboarding/OnboardingDetailsTwo"));

// ── User pages ──────────────────────────────────────────────────────────────
const Home = React.lazy(() => import("@/pages/user/Home"));
const HomeV2 = React.lazy(() => import("@/pages/user/HomeV2"));
const Dashboard = React.lazy(() => import("@/pages/user/Dashboard"));
const Coaches = React.lazy(() => import("@/pages/user/Coaches"));
const CoachChat = React.lazy(() => import("@/pages/user/CoachChat"));
const Documents = React.lazy(() => import("@/pages/user/Documents"));
const InterviewPractice = React.lazy(() => import("@/pages/user/InterviewPracticePage"));
const SurveysPage = React.lazy(() => import("@/pages/user/SurveysPage"));
const PrismExamPage = React.lazy(() => import("@/pages/prism-exam/PrismExamPage"));
// Public per-occupation Interview Practice role guides (marketing/landing → coach).
const InterviewRolesIndex = React.lazy(() => import("@/pages/interview-practice/InterviewRolesIndex"));
const InterviewRolePage = React.lazy(() => import("@/pages/interview-practice/InterviewRolePage"));
const Profile = React.lazy(() => import("@/pages/user/Profile"));
const UserSettingsPage = React.lazy(() => import("@/pages/user/Settings"));
const UserSettingsClassicPage = React.lazy(() => import("@/pages/user/SettingsClassic"));
const UserSettingsPrivacy = React.lazy(() => import("@/pages/user/SettingsPrivacy"));
const HelpPage = React.lazy(() => import("@/pages/user/Help"));
const SupportPage = React.lazy(() => import("@/pages/user/Support"));
// Wave 1 — new-design (HomeV2 system) variants of high-traffic user pages.
// Flag-gated additive swaps; classic pages stay reachable at /<path>/classic.
const CoachesV2 = React.lazy(() => import("@/pages/user/CoachesV2"));
const DashboardV2 = React.lazy(() => import("@/pages/user/DashboardV2"));
const HelpV2 = React.lazy(() => import("@/pages/user/HelpV2"));
// Wave 1 batch 2
const DocumentsV2 = React.lazy(() => import("@/pages/user/DocumentsV2"));
const PrismAssessmentV2 = React.lazy(() => import("@/pages/user/PrismAssessmentV2"));
const UserAnalyticsV2 = React.lazy(() => import("@/pages/user/AnalyticsV2"));
const FeedbackHistoryV2 = React.lazy(() => import("@/pages/user/FeedbackHistoryV2"));
const UserSettingsPrivacyV2 = React.lazy(() => import("@/pages/user/SettingsPrivacyV2"));
// Wave 1 batch 3
const ProfileV2 = React.lazy(() => import("@/pages/user/ProfileV2"));
const PrismAssessment = React.lazy(() => import("@/pages/user/PrismAssessment"));
const FeedbackHistory = React.lazy(() => import("@/pages/user/FeedbackHistory"));
const UserAnalytics = React.lazy(() => import("@/pages/user/Analytics"));
const MeridianChat = React.lazy(() => import("@/pages/user/MeridianChat"));
const BioCapture = React.lazy(() => import("@/pages/user/BioCapture"));
// Goals Studio — the person's own goals surface at /my/goals (Goals offering,
// Phase 3; renamed from Summit on 2026-09-04, the page files keep their names).
const GoalsStudioLayout = React.lazy(() => import("@/pages/summit/GoalsStudioLayout"));
const SummitDashboard = React.lazy(() => import("@/pages/summit/SummitDashboard"));
const SummitDiscovery = React.lazy(() => import("@/pages/summit/SummitDiscovery"));
const SummitGoals = React.lazy(() => import("@/pages/summit/SummitGoals"));
const SummitInterview = React.lazy(() => import("@/pages/summit/SummitInterview"));
const SummitSharing = React.lazy(() => import("@/pages/summit/SummitSharing"));
const SummitComingSoon = React.lazy(() => import("@/pages/summit/SummitComingSoon"));
const GoalRoadmapPage = React.lazy(() => import("@/pages/summit/GoalRoadmapPage"));
// My development — the member's own view of their Team Development Studio rows
// (TDS-4c). Self-scoped; needs no manager and carries no role prefix.
const MyDevelopment = React.lazy(() => import("@/pages/user/MyDevelopment"));
const MyResume = React.lazy(() => import("@/pages/user/MyResumePage"));
const MyProfile = React.lazy(() => import("@/pages/user/MyProfilePage"));
const MyRoadmap = React.lazy(() => import("@/pages/user/MyRoadmapPage"));
const DiagnosticChat = React.lazy(() => import("@/pages/user/DiagnosticChat"));

// ── Super Admin pages ───────────────────────────────────────────────────────
const SuperAdminDashboard = React.lazy(() => import("@/pages/super-admin/Dashboard"));
const OrganizationManagement = React.lazy(() => import("@/pages/super-admin/OrganizationManagement"));
const UserManagement = React.lazy(() => import("@/pages/super-admin/UserManagement"));
const SuperAdminUserMemory = React.lazy(() => import("@/pages/super-admin/UserMemory"));
const HelpSupportManagement = React.lazy(() => import("@/pages/super-admin/HelpSupportManagement"));
const LicenceDetailsPage = React.lazy(() => import("@/pages/super-admin/LicenceDetailsPage"));
const SuperAdminSettingsPage = React.lazy(() => import("@/pages/super-admin/Settings"));
const OrganizationView = React.lazy(() => import("@/pages/super-admin/OrganizationView"));
const OrganizationActivity = React.lazy(() => import("@/pages/super-admin/OrganizationActivity"));
const UserCoaches = React.lazy(() => import("@/pages/super-admin/UserCoaches"));
const AssetLibrary = React.lazy(() => import("@/pages/super-admin/AssetLibrary"));
const DocumentSearch = React.lazy(() => import("@/pages/super-admin/DocumentSearch"));
const AssetOpen = React.lazy(() => import("@/pages/super-admin/AssetOpen"));
const RlhfTraining = React.lazy(() => import("@/pages/super-admin/RlhfTraining"));
const DevTrafficReport = React.lazy(() => import("@/pages/super-admin/DevTrafficReport"));
const BroadcastAlert = React.lazy(() => import("@/pages/super-admin/BroadcastAlert"));
const SuperAdminAnalytics = React.lazy(() => import("@/pages/super-admin/Analytics"));
const PrismManagement = React.lazy(() => import("@/pages/super-admin/PrismManagement"));
const PrismCsvConverter = React.lazy(() => import("@/pages/super-admin/PrismCsvConverter"));
const PrismAccuracyScorer = React.lazy(() => import("@/pages/super-admin/PrismAccuracyScorer"));
const PractitionerRegistry = React.lazy(() => import("@/pages/super-admin/PractitionerRegistry"));
const Intake = React.lazy(() => import("@/pages/super-admin/Intake"));
const PrismExam = React.lazy(() => import("@/pages/super-admin/PrismExam"));
const CharacterLab = React.lazy(() => import("@/pages/super-admin/CharacterLab"));
const ProcessBuilderPage = React.lazy(() => import("@/pages/super-admin/ProcessBuilder"));

// ── Agent Trainer pages ────────────────────────────────────────────────────
const AgentTrainerDashboard = React.lazy(() => import("@/pages/super-admin/trainer/AgentTrainerDashboard"));
const AgentTrainerPromptStudio = React.lazy(() => import("@/pages/super-admin/trainer/PromptStudio"));
const AgentTrainerKnowledge = React.lazy(() => import("@/pages/super-admin/trainer/KnowledgeManager"));
const AgentTrainerTraining = React.lazy(() => import("@/pages/super-admin/trainer/TrainingPlanBuilder"));
const AgentTrainerCosts = React.lazy(() => import("@/pages/super-admin/trainer/CostDashboard"));
const AgentTrainerSimulator = React.lazy(() => import("@/pages/super-admin/trainer/ConversationSimulator"));
const AgentTrainerWorkflows = React.lazy(() => import("@/pages/super-admin/trainer/WorkflowDesigner"));
const AgentTrainerExecutions = React.lazy(() => import("@/pages/super-admin/trainer/ExecutionList"));
const AgentTrainerExecutionViewer = React.lazy(() => import("@/pages/super-admin/trainer/ExecutionViewer"));
const HitlDashboard = React.lazy(() => import("@/pages/super-admin/trainer/HitlDashboard"));

// ── Manager pages ───────────────────────────────────────────────────────────
const ManagerDashboard = React.lazy(() => import("@/pages/manager/DashboardSwitch"));
const ManagerJoinRequests = React.lazy(() => import("@/pages/manager/JoinRequests"));
const ManagerInterviews = React.lazy(() => import("@/pages/manager/Interviews"));
const ManagerJobDna = React.lazy(() => import("@/pages/manager/JobDna"));
// Team Development Studio (behind VITE_FEATURE_TEAM_DEVELOPMENT)
const DevelopmentStudio = React.lazy(() => import("@/pages/manager/development/DevelopmentStudio"));
const MemberDevelopmentWorkspace = React.lazy(() => import("@/pages/manager/development/MemberDevelopmentWorkspace"));
const StudentRoster = React.lazy(() => import("@/pages/manager/StudentRoster"));
const ManagerStudentCareerExercise = React.lazy(() => import("@/pages/manager/career-exercise/StudentCareerExercisePage"));
const WorkspaceSettings = React.lazy(() => import("@/pages/workspace/SettingsPage"));
const ManagerBulkImport = React.lazy(() => import("@/pages/manager/BulkImport"));
const ManagerSchedule = React.lazy(() => import("@/pages/manager/Schedule"));
// Combined Plan §A.E3.4 — task-agent pages.
// ROLE-C: the Workspace* pages are shared by manager and practitioner; each
// route passes `audience` for its prefix, which picks the chrome.
const WorkspaceJobBlueprint = React.lazy(() => import("@/pages/workspace/JobBlueprintPage"));
const WorkspaceInterviewPrep = React.lazy(() => import("@/pages/workspace/InterviewPrepPage"));
// Live Scored Candidate Interview — Phase 3. Candidate is NOT the signed-in user.
const WorkspaceInterviewLive = React.lazy(() => import("@/pages/workspace/InterviewLivePage"));
// Interview Studio — custom / topic-generated scored interview.
const WorkspaceInterviewStudio = React.lazy(() => import("@/pages/workspace/InterviewStudioPage"));
const SuperAdminInterviewStudio = React.lazy(() => import("@/pages/super-admin/InterviewStudioPage"));
const WorkspaceTalentStudioOverview = React.lazy(() => import("@/pages/workspace/TalentStudioOverviewPage"));
const WorkspaceTeamFit = React.lazy(() => import("@/pages/workspace/TeamFitPage"));
const SuperAdminTalentStudioOverview = React.lazy(() => import("@/pages/super-admin/TalentStudioOverviewPage"));
const SuperAdminInterviewLive = React.lazy(() => import("@/pages/super-admin/InterviewLivePage"));
// Character Lab for the coach roles — same body as the super-admin page, minus CSV.
const WorkspaceCharacterLab = React.lazy(() => import("@/pages/workspace/CharacterLabPage"));
const WorkspaceTeamComposition = React.lazy(() => import("@/pages/workspace/TeamCompositionPage"));
const OnboardingWizard = React.lazy(() => import("@/pages/onboarding/OnboardingWizardPage"));
const SuperAdminResearch = React.lazy(() => import("@/pages/super-admin/ResearchPage"));

// ── Company Admin pages ─────────────────────────────────────────────────────
const CompanyAdminDashboard = React.lazy(() => import("@/pages/company-admin/Dashboard"));
const CompanyAdminUsers = React.lazy(() => import("@/pages/company-admin/Users"));
const CompanyAdminOrganization = React.lazy(() => import("@/pages/company-admin/Organization"));
const CompanyAdminCosts = React.lazy(() => import("@/pages/company-admin/Costs"));
const CompanyAdminSettings = React.lazy(() => import("@/pages/company-admin/Settings"));
const CompanyAdminAnalytics = React.lazy(() => import("@/pages/company-admin/Analytics"));
const CompanyAdminBulkImport = React.lazy(() => import("@/pages/company-admin/BulkImport"));
const CompanyAdminObservability = React.lazy(() => import("@/pages/company-admin/Observability"));
const CompanyAdminCultureDocs = React.lazy(() => import("@/pages/company-admin/CultureDocs"));
// N-3: reachable only from the menu item the cohort_readout switch adds; the
// server refuses every read while the switch is off for the org.
const CompanyAdminCohortReadout = React.lazy(() => import("@/pages/company-admin/CohortReadout"));
const SuperAdminBulkImport = React.lazy(() => import("@/pages/super-admin/BulkImport"));
const SuperAdminObservability = React.lazy(() => import("@/pages/super-admin/Observability"));
const MentorManagement = React.lazy(() => import("@/pages/super-admin/MentorManagement"));
const KnowledgeBase = React.lazy(() => import("@/pages/super-admin/KnowledgeBase"));
const PrivacyCompliance = React.lazy(() => import("@/pages/super-admin/PrivacyCompliance"));
const ClientSignup = React.lazy(() => import("@/pages/super-admin/ClientSignup"));
const Curriculum = React.lazy(() => import("@/pages/super-admin/Curriculum"));
const CurriculumCatalog = React.lazy(() => import("@/pages/super-admin/CurriculumCatalog"));
const ClientEngagement = React.lazy(() => import("@/pages/super-admin/ClientEngagement"));
const Explainability = React.lazy(() => import("@/pages/super-admin/Explainability"));

// ── Practitioner pages ──────────────────────────────────────────────────────
// The old mock PractitionerDashboard is retired — /practitioner/dashboard now
// redirects to /practitioner/home (the new landing). Its unbuilt
// /api/practitioner/sessions call was 500-ing; Home uses the coachClient seam.
const PractitionerClients = React.lazy(() => import("@/pages/practitioner/Clients"));
const PractitionerMyPractice = React.lazy(() => import("@/pages/practitioner/MyPractice"));
const PractitionerWelcome = React.lazy(() => import("@/pages/welcome/PractitionerWelcome"));
const PractitionerAnalytics = React.lazy(() => import("@/pages/practitioner/Analytics"));
// Settings, the task-agent forms, Interview Live/Studio, Character Lab and Team
// Composition are shared with the manager (ROLE-C): the Workspace* pages above,
// mounted below with audience="practitioner".
// Phase 2 (Practitioner page wireframes) — Home, Meridian chat, and clickable
// placeholders for the Schedule/Meeting surfaces (built out in later phases).
const PractitionerHome = React.lazy(() => import("@/pages/practitioner/HomeSwitch"));
const PractitionerMeridianChat = React.lazy(() => import("@/pages/practitioner/MeridianChat"));
const PractitionerClientProfile = React.lazy(() => import("@/pages/practitioner/ClientProfile"));
const PractitionerStudentCareerExercise = React.lazy(() => import("@/pages/practitioner/career-exercise/StudentCareerExercisePage"));
const PractitionerSchedule = React.lazy(() => import("@/pages/practitioner/Schedule"));
const PractitionerMeeting = React.lazy(() => import("@/pages/practitioner/Meeting"));

// ── Distributor pages ───────────────────────────────────────────────────────
const DistributorDashboard = React.lazy(() => import("@/pages/distributor/Dashboard"));
const DistributorNetworkHub = React.lazy(() => import("@/pages/distributor/NetworkHub"));
const DistributorPractitioners = React.lazy(() => import("@/pages/distributor/Practitioners"));
const DistributorCredits = React.lazy(() => import("@/pages/distributor/Credits"));
const DistributorTerritory = React.lazy(() => import("@/pages/distributor/Territory"));
const DistributorSettings = React.lazy(() => import("@/pages/distributor/Settings"));
const DistributorAnalytics = React.lazy(() => import("@/pages/distributor/Analytics"));

// ── GRANT financial-aid vertical (flag-gated by enabled_verticals) ──────────
const GrantLayout = React.lazy(() => import("@/pages/grant/GrantLayout"));
const GrantDashboardPage = React.lazy(() => import("@/pages/grant/GrantDashboardPage"));
const GrantProfilePage = React.lazy(() => import("@/pages/grant/GrantProfilePage"));
const GrantFederalPage = React.lazy(() => import("@/pages/grant/GrantFederalPage"));
const GrantScholarshipsPage = React.lazy(() => import("@/pages/grant/GrantScholarshipsPage"));
const GrantInstitutionsPage = React.lazy(() => import("@/pages/grant/GrantInstitutionsPage"));
const GrantApplicationsPage = React.lazy(() => import("@/pages/grant/GrantApplicationsPage"));
const GrantComparePage = React.lazy(() => import("@/pages/grant/GrantComparePage"));
const GrantLoansPage = React.lazy(() => import("@/pages/grant/GrantLoansPage"));
const GrantPlanPage = React.lazy(() => import("@/pages/grant/GrantPlanPage"));
const GrantRosterPage = React.lazy(() => import("@/pages/grant/coach/RosterPage"));
const GrantStudentIntakePage = React.lazy(() => import("@/pages/grant/coach/StudentIntakePage"));

// Knowledge Continuity vertical — Program-Health dashboard (entitlement-gated)
const KceLayout = React.lazy(() => import("@/pages/knowledge-continuity/KceLayout"));
const KceDashboardPage = React.lazy(() => import("@/pages/knowledge-continuity/KceDashboardPage"));
const KceBlueprintPage = React.lazy(() => import("@/pages/knowledge-continuity/KceBlueprintPage"));
const KceCapturePage = React.lazy(() => import("@/pages/knowledge-continuity/KceCapturePage"));
const KceReviewConsolePage = React.lazy(() => import("@/pages/knowledge-continuity/KceReviewConsolePage"));
const KceCurriculumPage = React.lazy(() => import("@/pages/knowledge-continuity/KceCurriculumPage"));

// Lumen — B2C personal diagnostics + just-in-time coaching (entitlement-gated)
const LumenLayout = React.lazy(() => import("@/pages/lumen/LumenLayout"));
const LumenShell = React.lazy(() => import("@/pages/lumen/LumenNav"));
const LumenDashboard = React.lazy(() => import("@/pages/lumen/LumenDashboard"));
const LumenSelfPortrait = React.lazy(() => import("@/pages/lumen/SelfPortrait"));
const LumenMoments = React.lazy(() => import("@/pages/lumen/Moments"));
const LumenSettings = React.lazy(() => import("@/pages/lumen/LumenSettings"));
const LumenOnboarding = React.lazy(() => import("@/pages/lumen/onboarding/LumenOnboarding"));

// Direction Setting — the guided path from jobless to employed
// (entitlement-gated). The journey map is the home surface; each other route is
// one stage, reachable directly because the journey is resumed over weeks.
const DirectionSettingShell = React.lazy(() => import("@/pages/direction-setting/DirectionSettingNav"));
const DirectionJourney = React.lazy(() => import("@/pages/direction-setting/JourneyPage"));
const DirectionEstablish = React.lazy(() => import("@/pages/direction-setting/EstablishPage"));
const DirectionPortrait = React.lazy(() => import("@/pages/direction-setting/PortraitPage"));
const DirectionCareers = React.lazy(() => import("@/pages/direction-setting/CareersPage"));
const DirectionSalary = React.lazy(() => import("@/pages/direction-setting/SalaryPage"));
const DirectionGoals = React.lazy(() => import("@/pages/direction-setting/GoalsPage"));
const DirectionAlignment = React.lazy(() => import("@/pages/direction-setting/AlignmentPage"));
const DirectionMatches = React.lazy(() => import("@/pages/direction-setting/MatchesPage"));
const DirectionPlan = React.lazy(() => import("@/pages/direction-setting/PlanPage"));
const DirectionInterview = React.lazy(() => import("@/pages/direction-setting/InterviewPage"));
const DirectionRehearse = React.lazy(() => import("@/pages/direction-setting/RehearsePage"));
// Career & Education Discovery (DISC-1)
const DiscoveryShell = React.lazy(() => import("@/pages/career-discovery/DiscoveryShell"));
const DiscoveryJourney = React.lazy(() => import("@/pages/career-discovery/JourneyPage"));
const DiscoveryAbout = React.lazy(() => import("@/pages/career-discovery/AboutPage"));
const DiscoveryWho = React.lazy(() => import("@/pages/career-discovery/WhoPage"));
const DiscoveryCareers = React.lazy(() => import("@/pages/career-discovery/CareersPage"));
const DiscoveryPays = React.lazy(() => import("@/pages/career-discovery/PaysPage"));
const DiscoveryGoals = React.lazy(() => import("@/pages/career-discovery/GoalsPage"));
const DiscoveryAlignment = React.lazy(() => import("@/pages/career-discovery/AlignmentPage"));
const DiscoveryEducation = React.lazy(() => import("@/pages/career-discovery/EducationPage"));
const DiscoveryCost = React.lazy(() => import("@/pages/career-discovery/CostPage"));
const DiscoveryPlan = React.lazy(() => import("@/pages/career-discovery/PlanPage"));
const DiscoveryDegreePlan = React.lazy(() => import("@/pages/career-discovery/DegreePlanPage"));
const CareerExercisePage = React.lazy(() => import("@/pages/career-exercise/CareerExercisePage"));

// The Honor Foundation — Coach Workbench vertical (reskinned; entitlement-gated)
const HonorLanding = React.lazy(() => import("@/pages/honor/HonorLanding"));
const HonorLayout = React.lazy(() => import("@/pages/honor/HonorLayout"));
const HonorDashboard = React.lazy(() => import("@/pages/honor/HonorDashboard"));
const HonorCaseload = React.lazy(() => import("@/pages/honor/HonorCaseload"));
const HonorOnboard = React.lazy(() => import("@/pages/honor/HonorOnboard"));
const HonorEvaluate = React.lazy(() => import("@/pages/honor/HonorEvaluate"));
const HonorResume = React.lazy(() => import("@/pages/honor/HonorResume"));
const HonorMemberProfile = React.lazy(() => import("@/pages/honor/HonorMemberProfile"));
const HonorActivity = React.lazy(() => import("@/pages/honor/HonorActivity"));
const HonorSchedule = React.lazy(() => import("@/pages/honor/HonorSchedule"));
const HonorAdministration = React.lazy(() => import("@/pages/honor/HonorAdministration"));
const HonorAdminGuard = React.lazy(() => import("@/pages/honor/admin/HonorAdminGuard"));

// ── Job DNA / Job Blueprint authoring vertical (flag-gated by enabled_verticals) ──
const JobBlueprintLayout = React.lazy(() => import("@/pages/job-blueprint/JobBlueprintLayout"));
const JobBlueprintDashboardPage = React.lazy(() => import("@/pages/job-blueprint/JobBlueprintDashboardPage"));
const JobBlueprintAuthoringPage = React.lazy(() => import("@/pages/job-blueprint/JobBlueprintAuthoringPage"));
const JobBlueprintDnaDetailPage = React.lazy(() => import("@/pages/job-blueprint/JobBlueprintDnaDetailPage"));
const JobBlueprintCandidatesPage = React.lazy(() => import("@/pages/job-blueprint/JobBlueprintCandidatesPage"));
const JobBlueprintCandidateDetailPage = React.lazy(() => import("@/pages/job-blueprint/JobBlueprintCandidateDetailPage"));
const JobBlueprintPipelinePage = React.lazy(() => import("@/pages/job-blueprint/JobBlueprintPipelinePage"));
const JobBlueprintScorecardsPage = React.lazy(() => import("@/pages/job-blueprint/JobBlueprintScorecardsPage"));
const JobBlueprintAnalyticsPage = React.lazy(() => import("@/pages/job-blueprint/JobBlueprintAnalyticsPage"));
const DecisionPathPage = React.lazy(() => import("@/pages/job-blueprint/decision-path/DecisionPathPage"));
const DecisionPathRuleSetsPage = React.lazy(() => import("@/pages/job-blueprint/decision-path/DecisionPathRuleSetsPage"));
const DecisionPathCasePage = React.lazy(() => import("@/pages/job-blueprint/decision-path/DecisionPathCasePage"));

// ── Job-Fit vertical — person-side profile↔role matching (entitlement-gated) ──
const JobFitLayout = React.lazy(() => import("@/pages/job-fit/JobFitLayout"));
const JobFitMatchesPage = React.lazy(() => import("@/pages/job-fit/MatchesPage"));
const JobFitDetailPage = React.lazy(() => import("@/pages/job-fit/FitDetailPage"));
const JobFitGapsPage = React.lazy(() => import("@/pages/job-fit/GapsPage"));
const JobFitPathwayPage = React.lazy(() => import("@/pages/job-fit/PathwayPage"));
const JobFitCareerProfilePage = React.lazy(() => import("@/pages/job-fit/CareerProfilePage"));
const JobFitBlueprintPage = React.lazy(() => import("@/pages/job-fit/BlueprintStudioPage"));
const JobFitCoachPage = React.lazy(() => import("@/pages/job-fit/CoachPage"));
const JobFitTargetPage = React.lazy(() => import("@/pages/job-fit/TargetPreviewPage"));
const JobFitHistoryPage = React.lazy(() => import("@/pages/job-fit/FitHistoryPage"));
const JobFitShell = React.lazy(() => import("@/pages/job-fit/FitShell"));
const JobFitHome = React.lazy(() => import("@/pages/job-fit/JobFitHome"));

// ── Suspense wrapper helper ─────────────────────────────────────────────────
function withSuspense(element: React.ReactNode) {
  return <Suspense fallback={<LoadingSpinner />}>{element}</Suspense>;
}

// N-2: a surface the minor gate covers. Renders the page exactly as before
// unless the server says this person is held on it (see MinorGate).
function withMinorGate(surface: MinorGateSurface, element: React.ReactNode) {
  return withSuspense(<MinorGate surface={surface}>{element}</MinorGate>);
}

// ── /home surface resolver ──────────────────────────────────────────────────
// HomeV2 is the DEFAULT here as of 2026-08-01 (`isNewHomeEnabled`), unlike every
// other surface below, which stays opt-in behind `isNewUserSurfacesEnabled`.
// Both branches are lazy, so only the selected one is loaded, and the original
// stays reachable at /home/classic regardless of the flag (permanent rollback
// path). An explicit user choice still wins — the two predicates read the same
// localStorage key and differ only in what an ABSENT value means.
//
// The on-page Classic/New toggle was removed on 2026-08-06 (request). The flag
// still resolves, so a stored `"false"` set from the console is honoured, and
// /home/classic remains the permanent escape hatch — the switch went, not the
// destination.
function HomeSurface() {
  const enabled = isNewHomeEnabled();
  return (
    <Suspense fallback={<LoadingSpinner />}>
      {enabled ? <HomeV2 /> : <Home />}
    </Suspense>
  );
}

// ── Wave 1 surface resolvers ────────────────────────────────────────────────
// Flag-gated additive swaps for high-traffic user pages. Unlike /home there is
// no in-page toggle — the `new_user_surfaces` flag is flipped once (from the
// /home toggle or localStorage) and persists, so these read it at render and
// navigation picks up the current value. The classic page always stays at
// /<path>/classic. Rendered inside withSuspense so the lazy page can load.
function DashboardSurface() {
  return isNewUserSurfacesEnabled() ? <DashboardV2 /> : <Dashboard />;
}
function CoachesSurface() {
  return isNewUserSurfacesEnabled() ? <CoachesV2 /> : <Coaches />;
}
function HelpSurface() {
  return isNewUserSurfacesEnabled() ? <HelpV2 /> : <HelpPage />;
}
function DocumentsSurface() {
  return isNewUserSurfacesEnabled() ? <DocumentsV2 /> : <Documents />;
}
function PrismAssessmentSurface() {
  return isNewUserSurfacesEnabled() ? <PrismAssessmentV2 /> : <PrismAssessment />;
}
function UserAnalyticsSurface() {
  return isNewUserSurfacesEnabled() ? <UserAnalyticsV2 /> : <UserAnalytics />;
}
function FeedbackHistorySurface() {
  return isNewUserSurfacesEnabled() ? <FeedbackHistoryV2 /> : <FeedbackHistory />;
}
function UserSettingsPrivacySurface() {
  return isNewUserSurfacesEnabled() ? <UserSettingsPrivacyV2 /> : <UserSettingsPrivacy />;
}
function ProfileSurface() {
  return isNewUserSurfacesEnabled() ? <ProfileV2 /> : <Profile />;
}
// Meridian Chat used to carry its own in-page Classic/New toggle. Removed with
// the /home one on 2026-08-06 (request) — same reasoning: the flag still
// resolves, and /meridian/chat/classic stays as the escape hatch.
function MeridianChatSurface() {
  const enabled = isNewUserSurfacesEnabled();
  return (
    <Suspense fallback={<LoadingSpinner />}>
      <MeridianChat variant={enabled ? "v2" : "classic"} />
    </Suspense>
  );
}
// CoachChat + the Agent Trace Console follow the silent Wave-1 resolver (like
// Dashboard/Coaches): the new_user_surfaces flag picks the variant, and a
// /classic escape-hatch route always renders the original. Both keep every
// piece of chat machinery in the single component; only the skin differs.
function CoachChatSurface() {
  return isNewUserSurfacesEnabled() ? (
    <CoachChat variant="v2" />
  ) : (
    <CoachChat variant="classic" />
  );
}
function AgentTraceConsoleSurface() {
  return isNewUserSurfacesEnabled() ? (
    <DiagnosticChat variant="v2" />
  ) : (
    <DiagnosticChat variant="classic" />
  );
}

// ── JF-8 — Careers and Jobs, behind `job_fit_v2` ────────────────────────────
// The switch is read through JF-7's Favorites status (`GET
// /v1/agents/saved-jobs/status`, `applies_to_member(job_fit_v2)`), the same
// cached read FavoriteButton already makes. Anything but `true` — no row,
// false, loading, an error — renders `off`, which is the route exactly as it
// was before JF-8: no spinner, no extra wait.
function JobFitV2Route({ on, off }: { on: React.ReactNode; off: React.ReactNode }) {
  return <>{useSavedJobsEnabled() ? on : off}</>;
}
const CAREERS_AND_JOBS = "/vertical/job-fit/home";
// Discovery's Career areas step moves onto Careers and Jobs — but only for an
// account that can open Career Fit. A Discovery-only account keeps today's page
// (a redirect into a vertical it is not entitled to would bounce it to /home).
function DiscoveryCareersRoute() {
  const v2 = useSavedJobsEnabled();
  const jobFit = useVerticalAccess("job-fit");
  return v2 && jobFit.hasAccess ? <Navigate to={CAREERS_AND_JOBS} replace /> : withSuspense(<DiscoveryCareers />);
}

// FE-TALENT — Job Blueprint creation and Careers and Jobs, embedded IN Talent
// Studio for manager, practitioner and super-admin. The vertical pages are the
// same components; the embed page supplies the chrome, the job_fit_v2 + vertical
// gates and the navigation rebasing. The vertical routes above are unchanged.
const TalentStudioEmbedPage = React.lazy(() => import("@/pages/talent-studio/TalentStudioEmbedPage"));
function talentStudioEmbedRoutes(role: "super-admin" | "manager" | "practitioner"): RouteObject[] {
  const b = `/${role}/talent-studio`;
  const wrap = (panel: "blueprint" | "careers", el: React.ReactNode) =>
    withSuspense(
      <TalentStudioEmbedPage role={role} panel={panel}>
        {withSuspense(el)}
      </TalentStudioEmbedPage>,
    );
  return [
    { path: `${b}/job-blueprint`, element: wrap("blueprint", <JobBlueprintAuthoringPage />) },
    { path: `${b}/job-blueprint/dna/:id`, element: wrap("blueprint", <JobBlueprintDnaDetailPage />) },
    { path: `${b}/careers-jobs`, element: wrap("careers", <JobFitHome />) },
    { path: `${b}/careers-jobs/fit/:jobId`, element: wrap("careers", <JobFitDetailPage />) },
    { path: `${b}/careers-jobs/pathway`, element: wrap("careers", <JobFitPathwayPage />) },
    // FE-TS-CJ-SUB: the other three Job Fit sub-menu pages, in place.
    { path: `${b}/careers-jobs/blueprint`, element: wrap("careers", <JobFitBlueprintPage />) },
    { path: `${b}/careers-jobs/target`, element: wrap("careers", <JobFitTargetPage />) },
    { path: `${b}/careers-jobs/coach`, element: wrap("careers", <JobFitCoachPage />) },
  ];
}

// Central route configuration compatible with useRoutes
export const routes: RouteObject[] = [
  { path: "/", element: <Navigate to="/login" replace /> },
  {
    children: [
      { path: "/login", element: withSuspense(<Login />) },
      { path: "/signup", element: withSuspense(SELF_SIGNUP_ENABLED ? <SignUp /> : <SignUpClosed />) },
      { path: "/forgot", element: withSuspense(<ForgotPassword />) },
      { path: "/otp", element: withSuspense(<OTP />) },
      { path: "/reset-password", element: withSuspense(<ResetPassword />) },
      { path: "/accept-invitation", element: withSuspense(<AcceptInvitation />) },
      { path: "/social-login", element: withSuspense(<SocialLogin />) },
      { path: "/magic-login", element: withSuspense(<MagicLinkLogin />) },
      { path: "/magic-verify", element: withSuspense(<MagicLinkVerify />) },
      // The Honor Foundation — standalone Coach Workbench front door. Reuses the
      // platform magic-link auth; authed visitors are forwarded into the vertical.
      { path: "/honor", element: withSuspense(<HonorLanding />) },
      // Durable-link broker for confidential assets. Intentionally OUTSIDE the
      // role-gated /super-admin/* prefix: the page performs its own server-side
      // authorization and must be able to tell a non-super-admin plainly that
      // they lack access. Redirecting them to their own dashboard would read as
      // a broken link. The page reveals nothing without a verified session.
      { path: "/asset-open", element: withSuspense(<AssetOpen />) },
      { path: "/terms", element: withSuspense(<Terms />) },
      // N-8 — a shared Career Pathways Profile, opened by its recipient without
      // signing in. The link token is in the URL fragment; the page needs a code
      // mailed to the recipient, and the server refuses every link while dark.
      { path: "/career-pathways/view", element: withSuspense(<CareerPathwaysView />) },
      { path: "/privacy", element: withSuspense(<Privacy />) },
      // IN-2c — public "Register your interest" form. No sign-in; it posts
      // through its own request client with no auth interceptors, so a 401 or
      // 404 from the public route can never redirect a visitor to /login.
      { path: "/join", element: withSuspense(<JoinPage />) },
      // Public "Upcoming events", linked from /join; no sign-in. Reads the
      // public intake events route through the interceptor-free client, and
      // shows the old stub's copy while that route answers 404 (switch off).
      { path: "/events", element: withSuspense(<EventsPage />) },
      // Public Interview Practice role guides — landing pages that funnel into
      // the (auth-gated) coach. Static `/roles` outranks the `:slug` param.
      { path: "/interview-practice/roles", element: withSuspense(<InterviewRolesIndex />) },
      { path: "/interview-practice/:slug", element: withSuspense(<InterviewRolePage />) },
      // Wave 0 house style: the public /dev and /preview-home demo pages are gone.
      // The process builder that used to be public here now lives behind the
      // super-admin guard; this redirect keeps old links landing on it.
      { path: "/dev/process-builder", element: <Navigate to="/super-admin/agent-trainer/admin-templates" replace /> },
      // Wave 2 Lane 2.A (P7.1) — `/diagnostic-chat` is now a redirect to the super-admin-gated route.
      // The old path is kept public so any external link still lands somewhere useful.
      { path: "/diagnostic-chat", element: <Navigate to="/super-admin/agent-trace-console" replace /> },
    ],
  },

  {
    element: <ProtectedRoute />,
    children: [
      // User onboarding (authenticated-only)
      { path: "/onboarding/one", element: withSuspense(<OnboardingOne />) },
      { path: "/onboarding/two", element: withSuspense(<OnboardingTwo />) },
      { path: "/onboarding/three", element: withSuspense(<OnboardingThree />) },
      { path: "/onboarding/four", element: withSuspense(<OnboardingFour />) },
      { path: "/onboarding/five", element: withSuspense(<OnboardingFive />) },
      { path: "/onboarding/details/one", element: withSuspense(<OnboardingDetailsOne />) },
      { path: "/onboarding/details/two", element: withSuspense(<OnboardingDetailsTwo />) },
      // Combined Plan §A.E3.4 — onboarding wizard (Forge)
      { path: "/onboarding/wizard", element: withSuspense(<OnboardingWizard />) },

      // User pages
      // /home resolves to HomeV2 or Home via the new_user_surfaces flag.
      { path: "/home", element: withSuspense(<HomeSurface />) },
      // Permanent escape hatch — original Home, flag-independent.
      { path: "/home/classic", element: withSuspense(<Home />) },
      { path: "/dashboard", element: withSuspense(<DashboardSurface />) },
      { path: "/dashboard/classic", element: withSuspense(<Dashboard />) },
      { path: "/coaches", element: withSuspense(<CoachesSurface />) },
      { path: "/coaches/classic", element: withSuspense(<Coaches />) },
      { path: "/dashboard/:coach/chat", element: withSuspense(<CoachChatSurface />) },
      { path: "/dashboard/:coach/chat/classic", element: withSuspense(<CoachChat />) },
      { path: "/meridian/chat", element: withMinorGate("chat", <MeridianChatSurface />) },
      { path: "/meridian/chat/classic", element: withMinorGate("chat", <MeridianChat />) },
      // Bio Capture — Chronicle life-narrative surface (viewer + chat + memoir export)
      { path: "/bio", element: withSuspense(<BioCapture />) },
      // Goals Studio — the person's own goals surface (nested; GoalsStudioLayout
      // renders the role's chrome and the section pills). Index is the goal
      // list; the interview is its own page.
      {
        path: "/my/goals",
        element: withSuspense(<GoalsStudioLayout />),
        children: [
          { index: true, element: withSuspense(<SummitGoals />) },
          { path: "overview", element: withSuspense(<SummitDashboard />) },
          { path: "discovery", element: withSuspense(<SummitDiscovery />) },
          { path: "interview", element: withSuspense(<SummitInterview />) },
          { path: "sharing", element: withSuspense(<SummitSharing />) },
          // Coaches page removed 2026-11-19. Kept as a redirect so an old bookmark
          // lands on My Goals rather than the catch-all.
          { path: "coaches", element: <Navigate to="/my/goals" replace /> },
          { path: "coming-soon", element: withSuspense(<SummitComingSoon />) },
          // Feeds Phase 3 — dark unless the goal_targets switch is on (the page checks).
          { path: ":goalId/roadmap", element: withSuspense(<GoalRoadmapPage />) },
        ],
      },
      // My development — the member's own development rows, beside /my/goals in
      // the same namespace. Not nested under it: Goals Studio's layout pins its
      // seven pills in a test as an exact list, and this is a sibling surface
      // rather than one of that studio's sections.
      // Spelled literally, like every other path in this file (nothing here
      // imports ROUTES); `ROUTES.MY_DEVELOPMENT` is the same string and a test
      // asserts the two agree.
      { path: "/my/development", element: withSuspense(<MyDevelopment />) },
      // Résumé Writer (2026-10-19) — the person's own résumé, in the same `/my/*`
      // namespace so every role reaches it (ProtectedRoute gates role prefixes only).
      { path: "/my/resume", element: withSuspense(<MyResume />) },
      // My Profile (HOME-2) — the five profile pills on their own page. Not
      // /profile (account details, below), which is unchanged.
      { path: "/my/profile", element: withSuspense(<MyProfile />) },
      // My Roadmap — "Employment and Education" (HOME-3). A pill row only: every
      // pill links into the existing /vertical/* routes, so VerticalShell, the
      // Discovery switch and its age gate still decide what each page shows.
      { path: "/my/roadmap", element: withSuspense(<MyRoadmap />) },
      // /summit/* — the surface's old home — redirected here for one release
      // after Phase 3 (2026-09-04) and was retired the same day the surface
      // became Goals Studio (request: "I will deprecate the Summit interface").
      // Nothing in the app, and no email ever sent, links to /summit; a stale
      // bookmark now gets the platform's not-found page like any other dead URL.
      { path: "/documents", element: withMinorGate("documents", <DocumentsSurface />) },
      { path: "/documents/classic", element: withMinorGate("documents", <Documents />) },
      { path: "/interview-practice", element: withMinorGate("role_play", <InterviewPractice />) },
      // Surveys — build questionnaires + select one to take. Reachable by any
      // authenticated role; the page adapts its chrome via UnifiedLayout.
      { path: "/surveys", element: withSuspense(<SurveysPage />) },
      // PRISM exam for a granted user (manager or above with a grant). Every
      // role reaches the path; the page and every exam route ask the server.
      { path: "/prism-exam", element: withSuspense(<PrismExamPage />) },
      { path: "/profile", element: withSuspense(<ProfileSurface />) },
      { path: "/profile/classic", element: withSuspense(<Profile />) },
      { path: "/settings", element: withSuspense(<UserSettingsPage />) },
      // PI-4 S7 — claim a practitioner invite link after sign-in (any role).
      { path: "/welcome/practitioner", element: withSuspense(<PractitionerWelcome />) },
      // Permanent escape hatch — original Settings, flag-independent. The main
      // /settings resolves classic/V2 inside the shared Settings component via
      // the new_user_surfaces flag (shared across all six role Settings pages).
      { path: "/settings/classic", element: withSuspense(<UserSettingsClassicPage />) },
      { path: "/settings/privacy", element: withSuspense(<UserSettingsPrivacySurface />) },
      { path: "/settings/privacy/classic", element: withSuspense(<UserSettingsPrivacy />) },
      // Help & Support is the support-request surface: it posts to
      // support-service (/v1/support/tickets), which emails
      // contact@inspiresgenius.com on every submission.
      { path: "/help", element: withSuspense(<SupportPage />) },
      // The previous Help page — and its flag-gated V2 re-skin — posted to the
      // legacy monolith /v1/issues (which has no route on staging-b). Both are
      // preserved here rather than deleted.
      // NOT an escape hatch, despite the path. `/help` renders the
      // support-request surface; the Help PAGE lives here, and it resolves V2
      // vs classic like any other Wave-1 surface — hence HelpSurface rather
      // than HelpPage directly. Pointing this at HelpPage would make HelpV2
      // unreachable, which the "HelpSurface is unused" build error catches.
      { path: "/help/classic", element: withSuspense(<HelpSurface />) },
      // Alias so /support keeps working for anyone who has it bookmarked.
      { path: "/support", element: withSuspense(<SupportPage />) },
      { path: "/prism-assessment", element: withMinorGate("prism", <PrismAssessmentSurface />) },
      { path: "/prism-assessment/classic", element: withMinorGate("prism", <PrismAssessment />) },
      { path: "/feedback", element: withSuspense(<FeedbackHistorySurface />) },
      { path: "/feedback/classic", element: withSuspense(<FeedbackHistory />) },
      { path: "/analytics", element: withSuspense(<UserAnalyticsSurface />) },
      { path: "/analytics/classic", element: withSuspense(<UserAnalytics />) },

      // Super Admin pages
      { path: "/super-admin/dashboard", element: withSuspense(<SuperAdminDashboard />) },
      // Wave 0 Lane A — D8: TeamManagement stub deleted; UserManagement covers all platform users
      { path: "/super-admin/team", element: <Navigate to="/super-admin/users" replace /> },
      // Wave 0 Lane A — D2: CoachManagement deleted; MentorManagement is the canonical Agent Management page
      { path: "/super-admin/coaches", element: <Navigate to="/super-admin/mentor-management" replace /> },
      { path: "/super-admin/:userId/coaches", element: withSuspense(<UserCoaches />) },
      { path: "/super-admin/organizations", element: withSuspense(<OrganizationManagement />) },
      { path: "/super-admin/organizations/:id/view", element: withSuspense(<OrganizationView />) },
      { path: "/super-admin/organizations/:id/activity", element: withSuspense(<OrganizationActivity />) },
      { path: "/super-admin/users", element: withSuspense(<UserManagement />) },
      { path: "/super-admin/users/:userId/memory", element: withSuspense(<SuperAdminUserMemory />) },
      // House style W1 — the legacy issues pages were reachable by URL only and
      // are removed; old bookmarks land on the live Help & Support queue below.
      { path: "/super-admin/dashboard/issues", element: <Navigate to="/super-admin/support" replace /> },
      { path: "/super-admin/issues/:id", element: <Navigate to="/super-admin/support" replace /> },
      // Help and Support Management — support-service tickets (not the legacy
      // /v1/issues above). The emailed "Open this ticket" link lands on the
      // :ticketId route with ?claim=1 and assigns the admin who opened it.
      { path: "/super-admin/support", element: withSuspense(<HelpSupportManagement />) },
      { path: "/super-admin/support/:ticketId", element: withSuspense(<HelpSupportManagement />) },
      // Help & Support → Claude Code tab (CC.3). A static segment, so React Router
      // ranks it above :ticketId. The page hides the tab, and redirects this
      // route to the queue, unless GET /v1/dev-console/me grants access.
      { path: "/super-admin/support/claude-code", element: withSuspense(<HelpSupportManagement />) },
      { path: "/super-admin/dashboard/licences", element: withSuspense(<LicenceDetailsPage />) },
      { path: "/super-admin/settings", element: withSuspense(<SuperAdminSettingsPage />) },
      // House style W1 — the Project Log page only said the log had moved; it is
      // removed and old bookmarks open Analytics.
      { path: "/super-admin/project-log", element: <Navigate to="/super-admin/analytics" replace /> },
      { path: "/super-admin/asset-library", element: withSuspense(<AssetLibrary />) },
      { path: "/super-admin/document-search", element: withSuspense(<DocumentSearch />) },
      { path: "/super-admin/rlhf-training", element: withSuspense(<RlhfTraining />) },
      { path: "/super-admin/dev-traffic-report", element: withSuspense(<DevTrafficReport />) },
      { path: "/super-admin/broadcast-alert", element: withSuspense(<BroadcastAlert />) },
      { path: "/super-admin/interview-studio", element: withSuspense(<SuperAdminInterviewStudio />) },
      { path: "/super-admin/interview-live", element: withSuspense(<SuperAdminInterviewLive />) },
      // TS-2 — Talent Studio Overview: links to the stages of the group, no data.
      { path: "/super-admin/talent-studio", element: withSuspense(<SuperAdminTalentStudioOverview />) },
      ...talentStudioEmbedRoutes("super-admin"),
      // Combined Plan §A.E3.4 — document research (Sage)
      { path: "/super-admin/research", element: withSuspense(<SuperAdminResearch />) },
      // Saved-research workspace browser — Q + A pairs from POST /v1/tasks/results
      // House style W1 — the saved-research browser is the Library tab of the
      // Research page; its standalone address now opens Research.
      { path: "/super-admin/research-library", element: <Navigate to="/super-admin/research" replace /> },
      // Wave 2 Lane 2.B (P2.1 / D3) — PromptBuilder standalone superseded by the
      // MentorManagement → Prompt tab. Public path redirects so external links work.
      { path: "/super-admin/prompt-builder", element: <Navigate to="/super-admin/mentor-management?tab=prompt" replace /> },
      // Wave 0 Lane A — D1: AuditLog standalone page deleted; canonical view is the Audit Log tab on Analytics
      { path: "/super-admin/audit-log", element: <Navigate to="/super-admin/analytics?tab=audit" replace /> },
      { path: "/super-admin/analytics", element: withSuspense(<SuperAdminAnalytics />) },
      { path: "/super-admin/bulk-import", element: withSuspense(<SuperAdminBulkImport />) },
      { path: "/super-admin/observability", element: withSuspense(<SuperAdminObservability />) },
      // Wave 2 Lane 2.B (P2.2 / D4) — InteractionProtocol standalone superseded by
      // the MentorManagement → Protocol tab. Public path redirects.
      { path: "/super-admin/interaction-protocol", element: <Navigate to="/super-admin/mentor-management?tab=protocol" replace /> },
      { path: "/super-admin/mentor-management", element: withSuspense(<MentorManagement />) },
      // Wave 2 Lane 2.B (P2.3 / D7) — VoiceProviderSettings standalone superseded by
      // the MentorManagement → Voice tab. Public path redirects.
      { path: "/super-admin/voice-settings", element: <Navigate to="/super-admin/mentor-management?tab=voice" replace /> },
      { path: "/super-admin/knowledge-base", element: withSuspense(<KnowledgeBase />) },
      { path: "/super-admin/prism-management", element: withSuspense(<PrismManagement />) },
      { path: "/super-admin/prism-csv-converter", element: withSuspense(<PrismCsvConverter />) },
      { path: "/super-admin/prism-accuracy-scorer", element: withSuspense(<PrismAccuracyScorer />) },
      { path: "/super-admin/prism-exam", element: withSuspense(<PrismExam />) },
      { path: "/super-admin/practitioner-registry", element: withSuspense(<PractitionerRegistry />) },
      // Administration -> Intake (IN-3): public-form registrations and webinars.
      { path: "/super-admin/intake", element: withSuspense(<Intake />) },
      { path: "/super-admin/character-lab", element: withSuspense(<CharacterLab />) },
      // Wave 0.E (P5.1) — CulturalContent merged into KnowledgeBase as a domain filter.
      { path: "/super-admin/cultural-content", element: <Navigate to="/super-admin/knowledge-base?domain=cultural" replace /> },
      { path: "/super-admin/privacy-compliance", element: withSuspense(<PrivacyCompliance />) },
      // N-3: the company-admin read-out body with an organisation picker. The
      // server reads the cohort_readout switch against the PICKED org.
      { path: "/super-admin/cohort-readout", element: withSuspense(<CompanyAdminCohortReadout audience="super-admin" />) },
      // Administration -> Client Sign-Up. The detail route is registered AFTER
      // the list so the literal path is matched first; React Router v6 ranks
      // static segments above dynamic ones regardless, but keeping them adjacent
      // makes the pair obvious to the next reader.
      { path: "/super-admin/client-signup", element: withSuspense(<ClientSignup />) },
      { path: "/super-admin/client-signup/:engagementId", element: withSuspense(<ClientEngagement />) },
      // Administration -> Curriculum (CUR-2), super-admin only.
      { path: "/super-admin/curriculum", element: withSuspense(<Curriculum />) },
      { path: "/super-admin/curriculum/catalogs/:catalogId", element: withSuspense(<CurriculumCatalog />) },
      { path: "/super-admin/explainability", element: withSuspense(<Explainability />) },
      { path: "/super-admin/explainability/c/:sessionId", element: withSuspense(<Explainability />) },
      { path: "/super-admin/explainability/c/:sessionId/t/:turnId", element: withSuspense(<Explainability />) },
      // Wave 2 Lane 2.A (P7.1) — formerly `/diagnostic-chat`. Renamed to "Agent Trace Console" and gated to super-admin.
      { path: "/super-admin/agent-trace-console", element: withSuspense(<AgentTraceConsoleSurface />) },
      { path: "/super-admin/agent-trace-console/classic", element: withSuspense(<DiagnosticChat />) },
      { path: "/super-admin/process-builder", element: <Navigate to="/super-admin/agent-trainer/workflows" replace /> },

      // Agent Trainer routes
      { path: "/super-admin/agent-trainer", element: withSuspense(<AgentTrainerDashboard />) },
      { path: "/super-admin/agent-trainer/:agentId", element: withSuspense(<AgentTrainerDashboard />) },
      { path: "/super-admin/agent-trainer/:agentId/prompt", element: withSuspense(<AgentTrainerPromptStudio />) },
      { path: "/super-admin/agent-trainer/:agentId/knowledge", element: withSuspense(<AgentTrainerKnowledge />) },
      { path: "/super-admin/agent-trainer/:agentId/training", element: withSuspense(<AgentTrainerTraining />) },
      { path: "/super-admin/agent-trainer/:agentId/costs", element: withSuspense(<AgentTrainerCosts />) },
      { path: "/super-admin/agent-trainer/:agentId/test", element: withSuspense(<AgentTrainerSimulator />) },
      { path: "/super-admin/agent-trainer/workflows", element: withSuspense(<AgentTrainerWorkflows />) },
      // The full-screen process builder (saves to the agent-engine's admin templates,
      // a different store from the Workflow Designer above). Formerly public at /dev/process-builder.
      { path: "/super-admin/agent-trainer/admin-templates", element: withSuspense(<ProcessBuilderPage />) },
      { path: "/super-admin/agent-trainer/executions", element: withSuspense(<AgentTrainerExecutions />) },
      { path: "/super-admin/agent-trainer/executions/:executionId", element: withSuspense(<AgentTrainerExecutionViewer />) },
      { path: "/super-admin/agent-trainer/approvals", element: withSuspense(<HitlDashboard />) },

      // Manager pages
      // Resolves the Workbench (V2) or the classic dashboard from the
      // `new_user_surfaces` flag; /classic forces the original look as a
      // permanent escape hatch, matching /manager/development.
      { path: "/manager/dashboard", element: withSuspense(<ManagerDashboard />) },
      { path: "/manager/dashboard/classic", element: withSuspense(<ManagerDashboard variant="classic" />) },
      { path: "/manager/join-requests", element: withSuspense(<ManagerJoinRequests />) },
      { path: "/manager/interviews", element: withSuspense(<ManagerInterviews />) },
      { path: "/manager/job-dna", element: withSuspense(<ManagerJobDna />) },
      // Combined Plan §A.E3.4 — task-agent pages
      { path: "/manager/job-blueprint", element: withSuspense(<WorkspaceJobBlueprint audience="manager" />) },
      { path: "/manager/interview-prep", element: withSuspense(<WorkspaceInterviewPrep audience="manager" />) },
      // Live Scored Candidate Interview — Phase 3. Candidate is NOT the signed-in user.
      { path: "/manager/interview-live", element: withSuspense(<WorkspaceInterviewLive audience="manager" />) },
      { path: "/manager/interview-studio", element: withSuspense(<WorkspaceInterviewStudio audience="manager" />) },
      // TS-2 — Talent Studio Overview: links to the stages of the group, no data.
      { path: "/manager/talent-studio", element: withSuspense(<WorkspaceTalentStudioOverview audience="manager" />) },
      ...talentStudioEmbedRoutes("manager"),
      // TS-4a — Team fit: the matches team members have shared, read-only. Scores nobody.
      { path: "/manager/team-fit", element: withSuspense(<WorkspaceTeamFit audience="manager" />) },
      { path: "/manager/character-lab", element: withSuspense(<WorkspaceCharacterLab audience="manager" />) },
      { path: "/manager/team-composition", element: withSuspense(<WorkspaceTeamComposition audience="manager" />) },
      // TDS-U8 — the nine retired manager pages. Eight showed invented people
      // behind a "Sample data" banner and were in no menu; /manager/team was the
      // old roster the Studio replaced. Kept as redirects so a bookmark or an old
      // link lands on the Studio instead of a 404. The Studio route renders
      // whatever VITE_FEATURE_TEAM_DEVELOPMENT says (the flag only decides
      // whether the menu lists it), so this never sends a manager to a page that
      // will not render. A test per path: routes.integration.test.tsx.
      { path: "/manager/team", element: <Navigate to={ROUTES.MANAGER.DEVELOPMENT} replace /> },
      { path: "/manager/hiring", element: <Navigate to={ROUTES.MANAGER.DEVELOPMENT} replace /> },
      { path: "/manager/candidates", element: <Navigate to={ROUTES.MANAGER.DEVELOPMENT} replace /> },
      { path: "/manager/training", element: <Navigate to={ROUTES.MANAGER.DEVELOPMENT} replace /> },
      { path: "/manager/career-mgmt", element: <Navigate to={ROUTES.MANAGER.DEVELOPMENT} replace /> },
      { path: "/manager/team-building", element: <Navigate to={ROUTES.MANAGER.DEVELOPMENT} replace /> },
      { path: "/manager/leadership", element: <Navigate to={ROUTES.MANAGER.DEVELOPMENT} replace /> },
      { path: "/manager/prism-team", element: <Navigate to={ROUTES.MANAGER.DEVELOPMENT} replace /> },
      { path: "/manager/analytics", element: <Navigate to={ROUTES.MANAGER.DEVELOPMENT} replace /> },
      // Team Development Studio (roster + per-member workspace)
      // Team Development Studio. The page resolves classic vs the HomeV2 look
      // from the `new_user_surfaces` flag internally; /classic forces the
      // original look as a permanent escape hatch (static segment out-ranks
      // :memberId in the router).
      { path: "/manager/development", element: withSuspense(<DevelopmentStudio />) },
      { path: "/manager/development/classic", element: withSuspense(<DevelopmentStudio variant="classic" />) },
      { path: "/manager/development/:memberId", element: withSuspense(<MemberDevelopmentWorkspace />) },
      { path: "/manager/development/:memberId/classic", element: withSuspense(<MemberDevelopmentWorkspace variant="classic" />) },
      { path: "/manager/students", element: withSuspense(<StudentRoster />) },
      // CX-6 — ROUTES.MANAGER.CAREER_EXERCISE_STUDENT (a test asserts they agree).
      { path: "/manager/career-exercise/:studentId", element: withSuspense(<ManagerStudentCareerExercise />) },
      { path: "/manager/settings", element: withSuspense(<WorkspaceSettings audience="manager" />) },
      { path: "/manager/bulk-import", element: withSuspense(<ManagerBulkImport />) },
      { path: "/manager/schedule", element: withSuspense(<ManagerSchedule />) },

      // Company Admin pages
      { path: "/company-admin/dashboard", element: withSuspense(<CompanyAdminDashboard />) },
      { path: "/company-admin/users", element: withSuspense(<CompanyAdminUsers />) },
      { path: "/company-admin/organization", element: withSuspense(<CompanyAdminOrganization />) },
      { path: "/company-admin/costs", element: withSuspense(<CompanyAdminCosts />) },
      { path: "/company-admin/settings", element: withSuspense(<CompanyAdminSettings />) },
      { path: "/company-admin/bulk-import", element: withSuspense(<CompanyAdminBulkImport />) },
      { path: "/company-admin/analytics", element: withSuspense(<CompanyAdminAnalytics />) },
      { path: "/company-admin/observability", element: withSuspense(<CompanyAdminObservability />) },
      { path: "/company-admin/culture", element: withSuspense(<CompanyAdminCultureDocs />) },
      { path: "/company-admin/cohort-readout", element: withSuspense(<CompanyAdminCohortReadout />) },

      // Practitioner pages
      { path: "/practitioner/home", element: withSuspense(<PractitionerHome />) },
      { path: "/practitioner/home/classic", element: withSuspense(<PractitionerHome variant="classic" />) },
      // Team Development Studio for practitioners. Same component and same
      // token-scoped roster as the manager route; `audience` only swaps the
      // chrome and the member link, which must not point at /manager/* — a
      // practitioner has no such prefix in ROLE_PERMISSIONS.
      { path: "/practitioner/development", element: withSuspense(<DevelopmentStudio audience="practitioner" />) },
      { path: "/practitioner/development/classic", element: withSuspense(<DevelopmentStudio audience="practitioner" variant="classic" />) },
      { path: "/practitioner/development/:memberId", element: withSuspense(<MemberDevelopmentWorkspace audience="practitioner" />) },
      { path: "/practitioner/development/:memberId/classic", element: withSuspense(<MemberDevelopmentWorkspace audience="practitioner" variant="classic" />) },
      { path: "/practitioner/meridian-chat", element: withSuspense(<PractitionerMeridianChat />) },
      { path: "/practitioner/schedule", element: withSuspense(<PractitionerSchedule />) },
      { path: "/practitioner/meeting", element: withSuspense(<PractitionerMeeting />) },
      { path: "/practitioner/dashboard", element: <Navigate to="/practitioner/home" replace /> },
      { path: "/practitioner/clients", element: withSuspense(<PractitionerClients />) },
      { path: "/practitioner/clients/:clientId", element: withSuspense(<PractitionerClientProfile />) },
      // CX-6 — ROUTES.PRACTITIONER.CAREER_EXERCISE_STUDENT (a test asserts they agree).
      { path: "/practitioner/career-exercise/:studentId", element: withSuspense(<PractitionerStudentCareerExercise />) },
      // X-3 (Practitioner Programme): practitioner credits are retired — PRISM
      // surveys route to the practitioner's own PRISM site (D-P1), so there is
      // nothing left for a credit to buy. Redirect rather than drop, so an old
      // bookmark lands somewhere real instead of a 404.
      { path: "/practitioner/credits", element: <Navigate to="/practitioner/home" replace /> },
      // TDS U12 (CSA #2210): "Client PRISM Assessments" is retired. Its import
      // was refused for every practitioner (U12-F1) and its list read a store
      // with no rows; the import now lives on each client's page. An old link
      // lands on the client list instead of a 404.
      { path: "/practitioner/prism-clients", element: <Navigate to={ROUTES.PRACTITIONER.CLIENTS} replace /> },
      // PI-2: the practitioner's own code and PRISM ids (GET /v1/agents/practitioner-registry/me).
      { path: "/practitioner/practice", element: withSuspense(<PractitionerMyPractice />) },
      { path: "/practitioner/settings", element: withSuspense(<WorkspaceSettings audience="practitioner" />) },
      { path: "/practitioner/analytics", element: withSuspense(<PractitionerAnalytics />) },
      // Wave 4 Lane 4.D (P7.2) — task-agent forms now available to practitioner
      { path: "/practitioner/job-blueprint", element: withSuspense(<WorkspaceJobBlueprint audience="practitioner" />) },
      { path: "/practitioner/interview-prep", element: withSuspense(<WorkspaceInterviewPrep audience="practitioner" />) },
      // Live Scored Candidate Interview — Phase 3. Candidate is NOT the signed-in user.
      { path: "/practitioner/interview-live", element: withSuspense(<WorkspaceInterviewLive audience="practitioner" />) },
      { path: "/practitioner/interview-studio", element: withSuspense(<WorkspaceInterviewStudio audience="practitioner" />) },
      { path: "/practitioner/talent-studio", element: withSuspense(<WorkspaceTalentStudioOverview audience="practitioner" />) },
      ...talentStudioEmbedRoutes("practitioner"),
      { path: "/practitioner/team-fit", element: withSuspense(<WorkspaceTeamFit audience="practitioner" />) },
      { path: "/practitioner/character-lab", element: withSuspense(<WorkspaceCharacterLab audience="practitioner" />) },
      { path: "/practitioner/team-composition", element: withSuspense(<WorkspaceTeamComposition audience="practitioner" />) },

      // Distributor pages
      { path: "/distributor/dashboard", element: withSuspense(<DistributorDashboard />) },
      { path: "/distributor/network", element: withSuspense(<DistributorNetworkHub />) },
      { path: "/distributor/practitioners", element: withSuspense(<DistributorPractitioners />) },
      { path: "/distributor/credits", element: withSuspense(<DistributorCredits />) },
      { path: "/distributor/territory", element: withSuspense(<DistributorTerritory />) },
      { path: "/distributor/settings", element: withSuspense(<DistributorSettings />) },
      { path: "/distributor/analytics", element: withSuspense(<DistributorAnalytics />) },

      // GRANT financial-aid vertical — entitlement-gated inside GrantLayout,
      // which wraps every child in the existing AppShell. Unentitled users are
      // redirected to /home by the layout.
      {
        path: "/vertical/grant",
        element: withSuspense(<GrantLayout />),
        children: [
          { index: true, element: <Navigate to="/vertical/grant/dashboard" replace /> },
          { path: "dashboard", element: withSuspense(<GrantDashboardPage />) },
          { path: "profile", element: withSuspense(<GrantProfilePage />) },
          { path: "federal", element: withSuspense(<GrantFederalPage />) },
          { path: "scholarships", element: withSuspense(<GrantScholarshipsPage />) },
          { path: "institutions", element: withSuspense(<GrantInstitutionsPage />) },
          { path: "applications", element: withSuspense(<GrantApplicationsPage />) },
          { path: "compare", element: withSuspense(<GrantComparePage />) },
          { path: "loans", element: withSuspense(<GrantLoansPage />) },
          { path: "plan", element: withSuspense(<GrantPlanPage />) },
          // Coach surface — roster + per-student intake (coach-capable roles).
          { path: "coach/students", element: withSuspense(<GrantRosterPage />) },
          { path: "coach/students/:studentId", element: withSuspense(<GrantStudentIntakePage />) },
        ],
      },

      // Knowledge Continuity vertical — entitlement-gated inside KceLayout,
      // which wraps every child in the existing AppShell. Unentitled users are
      // redirected to /home by the layout.
      {
        path: "/vertical/knowledge-continuity",
        element: withSuspense(<KceLayout />),
        children: [
          { index: true, element: <Navigate to="/vertical/knowledge-continuity/dashboard" replace /> },
          { path: "dashboard", element: withSuspense(<KceDashboardPage />) },
          { path: "blueprint", element: withSuspense(<KceBlueprintPage />) },
          { path: "capture", element: withSuspense(<KceCapturePage />) },
          { path: "review", element: withSuspense(<KceReviewConsolePage />) },
          { path: "curriculum", element: withSuspense(<KceCurriculumPage />) },
        ],
      },

      // Lumen — B2C personal diagnostics + JIT coaching. Entitlement-gated
      // inside LumenLayout, which wraps every child in the existing AppShell.
      // Unentitled users are redirected to /home by the layout.
      {
        path: "/vertical/lumen",
        element: withSuspense(<LumenLayout />),
        children: [
          { index: true, element: <Navigate to="/vertical/lumen/dashboard" replace /> },
          // Pathless layout: the in-vertical nav renders above every tool page.
          // Onboarding sits outside it deliberately — it is a funnel, and a row
          // of links to surfaces that are not ready yet invites leaving it.
          {
            element: withSuspense(<LumenShell />),
            children: [
              { path: "dashboard", element: withSuspense(<LumenDashboard />) },
              { path: "self-portrait", element: withSuspense(<LumenSelfPortrait />) },
              { path: "moments", element: withSuspense(<LumenMoments />) },
              // Personal coaching was retired 2026-08-12; the page and hook are
              // deleted. This redirect exists only so old links and bookmarks
              // land on the dashboard — without it the global "*" catch-all
              // below sends them to /login, which bounces a signed-in user to a
              // login screen for a page that simply no longer exists.
              {
                path: "coaching",
                element: <Navigate to="/vertical/lumen/dashboard" replace />,
              },
              { path: "settings", element: withSuspense(<LumenSettings />) },
            ],
          },
          { path: "onboarding", element: withSuspense(<LumenOnboarding />) },
        ],
      },

      // Direction Setting — entitlement-gated by VerticalShell, which wraps
      // every child in the existing AppShell and redirects unentitled users.
      // Nothing inside is locked by stage: every stage is enterable and
      // explains what it is missing rather than refusing.
      {
        path: "/vertical/direction-setting",
        element: <VerticalShell vertical="direction-setting" />,
        children: [
          { index: true, element: <Navigate to="/vertical/direction-setting/journey" replace /> },
          // Pathless layout: the in-vertical nav renders above every stage page.
          {
            element: withSuspense(<DirectionSettingShell />),
            children: [
              { path: "journey", element: withSuspense(<DirectionJourney />) },
              { path: "establish", element: withSuspense(<DirectionEstablish />) },
              { path: "portrait", element: withSuspense(<DirectionPortrait />) },
              { path: "careers", element: withSuspense(<DirectionCareers />) },
              { path: "salary", element: withSuspense(<DirectionSalary />) },
              { path: "goals", element: withSuspense(<DirectionGoals />) },
              { path: "alignment", element: withSuspense(<DirectionAlignment />) },
              { path: "matches", element: withSuspense(<DirectionMatches />) },
              { path: "plan", element: withSuspense(<DirectionPlan />) },
              { path: "interview", element: withSuspense(<DirectionInterview />) },
              { path: "rehearse", element: withSuspense(<DirectionRehearse />) },
            ],
          },
        ],
      },

      // Career & Education Discovery (DISC-1) — gated by VerticalShell on the
      // `career-discovery` entitlement; the shell below adds the server
      // switch and the age floor before any stage renders.
      {
        path: "/vertical/career-discovery",
        element: <VerticalShell vertical="career-discovery" />,
        children: [
          { index: true, element: <Navigate to="/vertical/career-discovery/journey" replace /> },
          // CX-5: the career exploration exercise. Its own gate (the server's
          // `career_exercise` switch; off or a failed read redirects to the
          // vertical's home), so it sits beside DiscoveryShell, not inside it.
          { path: "exercise", element: withSuspense(<CareerExercisePage />) },
          {
            element: withSuspense(<DiscoveryShell />),
            children: [
              { path: "journey", element: withSuspense(<DiscoveryJourney />) },
              { path: "about", element: withSuspense(<DiscoveryAbout />) },
              { path: "who", element: withSuspense(<DiscoveryWho />) },
              // JF-8: with job_fit_v2 on, Career areas is the fields filter on Careers and Jobs.
              { path: "careers", element: <DiscoveryCareersRoute /> },
              { path: "pays", element: withSuspense(<DiscoveryPays />) },
              { path: "goals", element: withSuspense(<DiscoveryGoals />) },
              { path: "alignment", element: withSuspense(<DiscoveryAlignment />) },
              // DISC-2: renders the same "Coming next" page until the server
              // reports the education stage available (its own switch).
              { path: "education", element: withSuspense(<DiscoveryEducation />) },
              // DISC-3: CostPage renders this same Coming next page until the server
              // reports the cost stage available (its own switch, with education's).
              { path: "cost", element: withSuspense(<DiscoveryCost />) },
              { path: "plan", element: withSuspense(<DiscoveryPlan />) },
              // DISC-5: the degree plan. Not a stage (the stage list is the
              // server's); reached from Programs at your school, and it says so
              // when the server hasn't switched it on.
              { path: "degree-plan", element: withSuspense(<DiscoveryDegreePlan />) },
            ],
          },
        ],
      },

      // The Honor Foundation — Coach Workbench vertical. Reskinned (navy/orange
      // THF chrome) and entitlement-gated inside HonorLayout, which redirects
      // users lacking the "honor" entitlement to /home.
      {
        path: "/vertical/honor",
        element: withSuspense(<HonorLayout />),
        children: [
          { index: true, element: <Navigate to="/vertical/honor/dashboard" replace /> },
          { path: "dashboard", element: withSuspense(<HonorDashboard />) },
          { path: "caseload", element: withSuspense(<HonorCaseload />) },
          { path: "onboard", element: withSuspense(<HonorOnboard />) },
          { path: "evaluate", element: withSuspense(<HonorEvaluate />) },
          { path: "resume", element: withSuspense(<HonorResume />) },
          { path: "activity", element: withSuspense(<HonorActivity />) },
          { path: "schedule", element: withSuspense(<HonorSchedule />) },
          {
            path: "administration",
            element: withSuspense(
              <HonorAdminGuard>
                <HonorAdministration />
              </HonorAdminGuard>,
            ),
          },
          // Member workspace — no id lands on the first assigned member.
          { path: "member", element: withSuspense(<HonorMemberProfile />) },
          { path: "member/:memberId", element: withSuspense(<HonorMemberProfile />) },
        ],
      },

      // Job-Fit vertical — a logged-in user matches their OWN PRISM profile
      // against published Job DNAs. Entitlement-gated inside JobFitLayout,
      // which wraps every child in the shared AppShell and redirects users
      // lacking the "job-fit" entitlement to /home.
      {
        path: "/vertical/job-fit",
        element: withSuspense(<JobFitLayout />),
        children: [
          // JF-8: with job_fit_v2 on, the vertical opens on Careers and Jobs; off, as before.
          {
            index: true,
            element: (
              <JobFitV2Route
                off={<Navigate to="/vertical/job-fit/matches" replace />}
                on={<Navigate to={CAREERS_AND_JOBS} replace />}
              />
            ),
          },
          // Pathless layout route: renders the in-vertical nav above every page.
          {
            element: withSuspense(<JobFitShell />),
            children: [
              // JF-8: Careers and Jobs (D6). Off, the path is unknown to today's menus
              // and sends anyone who types it to My fit, so nothing new shows and
              // nothing 404s.
              {
                path: "home",
                element: (
                  <JobFitV2Route
                    off={<Navigate to="/vertical/job-fit/matches" replace />}
                    on={withSuspense(<JobFitHome />)}
                  />
                ),
              },
              // JF-8: My fit and Growth areas fold into Careers and Jobs when job_fit_v2 is on.
              {
                path: "matches",
                element: (
                  <JobFitV2Route
                    off={withSuspense(<JobFitMatchesPage />)}
                    on={<Navigate to={CAREERS_AND_JOBS} replace />}
                  />
                ),
              },
              { path: "fit/:jobId", element: withSuspense(<JobFitDetailPage />) },
              { path: "history/:snapshotId", element: withSuspense(<JobFitHistoryPage />) },
              {
                path: "gaps",
                element: (
                  <JobFitV2Route
                    off={withSuspense(<JobFitGapsPage />)}
                    on={<Navigate to={CAREERS_AND_JOBS} replace />}
                  />
                ),
              },
              { path: "pathway", element: withSuspense(<JobFitPathwayPage />) },
              { path: "profile", element: withSuspense(<JobFitCareerProfilePage />) },
              { path: "blueprint", element: withSuspense(<JobFitBlueprintPage />) },
              { path: "coach", element: withSuspense(<JobFitCoachPage />) },
              { path: "target", element: withSuspense(<JobFitTargetPage />) },
            ],
          },
        ],
      },

      // Job DNA / Job Blueprint authoring vertical — entitlement-gated inside
      // JobBlueprintLayout, which wraps every child in the existing AppShell.
      // Unentitled users are redirected to /home by the layout. The authoring
      // create → benchmark → save → reload flow hits the live /v1/blueprint/*
      // backend; the matching / fit surfaces read the same endpoints (gated).
      {
        path: "/vertical/job-blueprint",
        element: withSuspense(<JobBlueprintLayout />),
        children: [
          { index: true, element: <Navigate to="/vertical/job-blueprint/dashboard" replace /> },
          { path: "dashboard", element: withSuspense(<JobBlueprintDashboardPage />) },
          { path: "authoring", element: withSuspense(<JobBlueprintAuthoringPage />) },
          { path: "dna/:id", element: withSuspense(<JobBlueprintDnaDetailPage />) },
          { path: "candidates", element: withSuspense(<JobBlueprintCandidatesPage />) },
          { path: "candidates/:candidateId", element: withSuspense(<JobBlueprintCandidateDetailPage />) },
          { path: "pipeline", element: withSuspense(<JobBlueprintPipelinePage />) },
          { path: "scorecards", element: withSuspense(<JobBlueprintScorecardsPage />) },
          { path: "analytics", element: withSuspense(<JobBlueprintAnalyticsPage />) },
          // Decision path: every page renders "not enabled" unless the server's
          // switch applies to the caller (all its routes 403 while off).
          { path: "decision-path", element: withSuspense(<DecisionPathPage />) },
          { path: "decision-path/rule-sets", element: withSuspense(<DecisionPathRuleSetsPage />) },
          { path: "decision-path/cases/:caseId", element: withSuspense(<DecisionPathCasePage />) },
        ],
      },
    ],
  },
  // BOUNCE-1: waits for the stale-bundle check before giving up, so a path
  // that is new in a deploy reloads at the same URL instead of bouncing to the
  // role home. Otherwise /login exactly as before, with no state.from.
  { path: "*", element: <UnknownRouteFallback /> },
];

export default routes;
