import { useTranslation } from "react-i18next";
import { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import SearchBar from "@/components/shared/SearchBar";
import AccountSettings from "@/components/settings/AccountSettings";
import { useMe } from "@/hooks/user/useMe";
import { useChangePassword } from "@/hooks/user/useChangePassword";
import { toast } from "sonner";
import { useForm } from "react-hook-form";
import type {
  ChangePasswordFormValues,
  EditProfileFormValues,
  GenderOption,
  ProfileData,
} from "@/types/settings";
import { useUpdateProfile } from "@/hooks/onboarding/useUpdateProfile";
import { useAuth } from "@/context/useAuth";
import { ROLES } from "@/constants/routes";
import { Link } from "react-router-dom";
import { NotificationPreferences } from "@/components/NotificationPreferences";
import AgentEngineToggle from "@/components/settings/AgentEngineToggle";
import PrivacySettings from "@/components/settings/PrivacySettings";
import RetentionSettings from "@/components/settings/RetentionSettings";
import MeetingLocationSettings from "@/components/settings/MeetingLocationSettings";
import PersonalDataSettings from "@/components/shared/settings/PersonalDataSettings";
import AssessmentsSettings from "@/components/shared/settings/AssessmentsSettings";
import { V2Panel, SectionLabel } from "@/components/v2";
import { isNewUserSurfacesEnabled } from "@/lib/surfaceFlags";
import SurveysSettingsCard from "@/components/settings/SurveysSettingsCard";
import { ReadingLevelSlider } from "@/components/profile/ReadingLevelSlider";
import PractitionerCodeCard from "@/components/settings/PractitionerCodeCard";
import PractitionerInvitationsCard from "@/components/settings/PractitionerInvitationsCard";
import { usePractitionerProgrammeEnabled } from "@/hooks/switches/usePractitionerProgrammeEnabled";

export type SettingsVariant = "classic" | "v2";

/**
 * Which Settings surface is being rendered.
 *
 * All six role pages mount this same component, so a role check alone
 * cannot distinguish "the super-admin's own Administration settings"
 * from "the user Settings page, viewed by someone who happens to be a
 * super-admin". Operator-only tiles need the latter distinction: a
 * super-admin visiting /settings is looking at the USER surface and
 * should see what a user sees.
 */
export type SettingsSurface = "role" | "administration";

/** Roles that get the Personal Data card with View / Replace Resume. The user
 *  role also has the card, with the plain upload row it always had. */
const PERSONAL_DATA_RESUME_MANAGER_ROLES: string[] = [
  ROLES.SUPER_ADMIN,
  ROLES.MANAGER,
  ROLES.PRACTITIONER,
];

/**
 * Shared Settings surface (used by all 6 role pages).
 *
 * `variant="v2"` re-skins the page to the HomeV2 design system: the cream
 * `<V2Panel>` page frame, a visible eyebrow + serif "Settings" heading (the
 * classic header is intentionally `invisible`), and orange-accent legal links.
 * Every child settings card, hook, form and role-gate is shared and unchanged
 * — only the page frame + header + link accent differ. When no `variant` is
 * passed the surface resolves from the `new_user_surfaces` flag, so all six
 * role Settings pages pick up V2 together (flag OFF → classic). The
 * `/settings/classic` route forces `variant="classic"` as a permanent escape
 * hatch.
 */
export default function Settings({
  variant,
  surface = "role",
}: {
  variant?: SettingsVariant;
  surface?: SettingsSurface;
} = {}) {
  const { t } = useTranslation("shellUi");
  const isV2 = variant ? variant === "v2" : isNewUserSurfacesEnabled();
  const { user, markFullName } = useAuth();
  const role = user?.role;
  const practitionerProgrammeOn = usePractitionerProgrammeEnabled();
  const { data: meResp, isPending: meLoading } = useMe<{
    sub: string;
    groups: string[];
    user_role: string;
    is_onboarded: string;
    email: string;
    first_name?: string;
    last_name?: string;
    full_name?: string;
    date_of_birth?: string;
    additional_info?: string;
    is_password_change_allowed?: boolean;
    role?: string;
    gender?: string;
    ethnicity?: string;
    cultural_affinity?: string;
  }>();

  const changePasswordForm = useForm<ChangePasswordFormValues>({
    defaultValues: {
      current_password: "",
      new_password: "",
      confirm_password: "",
    },
  });
  const [changePasswordOpen, setChangePasswordOpen] = useState(false);
  const editProfileForm = useForm<EditProfileFormValues>({
    defaultValues: {
      firstName: "",
      lastName: "",
      email: "",
      dateOfBirth: "",
      additionalInfo: "",
      gender: "",
      ethnicity: "",
      culturalAffinity: "",
    },
  });
  const [editProfileOpen, setEditProfileOpen] = useState(false);

  const changePasswordMutation = useChangePassword();

  const upsertProfileMutation = useUpdateProfile();

  const handleChangePassword = async (payload: {
    current_password: string;
    new_password: string;
    confirm_password: string;
  }) => {
    changePasswordMutation.mutate(payload, {
      onSuccess: (response) => {
        toast.success(response.message ?? t("settings.passwordChanged", { defaultValue: "Password changed successfully" }));
        setChangePasswordOpen(false);
        changePasswordForm.reset();
      },
      onError: (error) => {
        const msg =
          (
            error as {
              response?: { data?: { message?: string } };
              message?: string;
            }
          ).response?.data?.message ??
          error.message ??
          t("settings.passwordChangeFailed", { defaultValue: "Failed to change password" });
        toast.error(msg);
      },
    });
  };

  // Profile data
  const [profileData, setProfileData] = useState<ProfileData>({
    firstName: "",
    lastName: "",
    email: "",
    dateOfBirth: "",
    category: "",
    role: "",
  });

  useEffect(() => {
    const data = meResp?.data;
    if (!data) return;
    const mapped = {
      email: data.email ?? "",
      firstName: data.first_name ?? "",
      lastName: data.last_name ?? "",
      dateOfBirth: data.date_of_birth ?? "",
      additionalInfo: data.additional_info ?? "",
      passwordChangeAllowed: data.is_password_change_allowed ?? false,
      role: data.role ?? "",
      gender: (data.gender ?? "") as GenderOption,
      ethnicity: data.ethnicity ?? "",
      culturalAffinity: data.cultural_affinity ?? "",
    };
    setProfileData((prev) => ({
      ...prev,
      ...mapped,
    }));
    const current = editProfileForm.getValues();
    editProfileForm.reset({
      ...current,
      ...mapped,
    });
  }, [meResp, editProfileForm]);

  const handleProfileUpdate = (updatedData: typeof profileData) => {
    setProfileData(updatedData);
  };

  const handleEditProfileSubmit = async (values: EditProfileFormValues) => {
    const payload = {
      first_name: values.firstName,
      last_name: values.lastName,
      date_of_birth: values.dateOfBirth,
      additional_info: values.additionalInfo || undefined,
      gender: values.gender || undefined,
      ethnicity: values.ethnicity || undefined,
      cultural_affinity: values.culturalAffinity || undefined,
    };
    upsertProfileMutation.mutate(payload, {
      onSuccess: (resp) => {
        toast.success(resp?.message ?? t("settings.profileUpdated", { defaultValue: "Profile updated successfully" }));
        setProfileData((prev) => ({
          ...prev,
          firstName: values.firstName,
          lastName: values.lastName,
          dateOfBirth: values.dateOfBirth,
          additionalInfo: values.additionalInfo,
          gender: values.gender,
          ethnicity: values.ethnicity,
          culturalAffinity: values.culturalAffinity,
          email: prev.email,
        }));
        const fullName = `${values.firstName} ${values.lastName}`.trim();
        if (fullName) {
          markFullName(fullName);
        }
        setEditProfileOpen(false);
        editProfileForm.reset(values);
      },
      onError: (error) => {
        const msg =
          (
            error as {
              response?: { data?: { message?: string } };
              message?: string;
            }
          ).response?.data?.message ??
          (error as Error).message ??
          t("settings.profileUpdateFailed", { defaultValue: "Failed to update profile" });
        toast.error(msg);
      },
    });
  };

  const handleLogout = () => {
    if (confirm(t("settings.logoutConfirm", { defaultValue: "Are you sure you want to logout?" }))) {
      alert(t("settings.loggedOut", { defaultValue: "Logged out successfully!" }));
    }
  };

  // Legal links: orange brand accent in V2, the original blue in classic.
  const legalLinkClass = isV2
    ? "text-accent-orange-dark hover:text-accent-orange text-sm underline"
    : "text-blue-600 hover:text-blue-800 text-sm underline";

  const content = (
    <>
        {isV2 ? (
          <div data-testid="settings-v2-header">
            <SectionLabel>{t("settings.eyebrow", { defaultValue: "Account & Preferences" })}</SectionLabel>
            <h1 className="font-serif text-[22px] leading-tight tracking-tight text-ink">
              {t("settings.title", { defaultValue: "Settings" })}
            </h1>
          </div>
        ) : (
          <div className="invisible mb-0 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2">
            <h1 className="text-2xl font-semibold tracking-tight">{t("settings.title", { defaultValue: "Settings" })}</h1>
            <SearchBar />
          </div>
        )}

        {/* Account Settings Card */}
        <div data-tour="settings-account">
          <AccountSettings
            profileData={profileData}
            onProfileUpdate={handleProfileUpdate}
            onLogout={handleLogout}
            onChangePassword={handleChangePassword}
            isChangingPassword={changePasswordMutation.isPending}
            changePasswordOpen={changePasswordOpen}
            onChangePasswordOpenChange={setChangePasswordOpen}
            changePasswordForm={changePasswordForm}
            editProfileOpen={editProfileOpen}
            onEditProfileOpenChange={setEditProfileOpen}
            editProfileForm={editProfileForm}
            onEditProfileSubmit={handleEditProfileSubmit}
            isProfileLoading={!!meLoading}
            isUpdatingProfile={!!upsertProfileMutation.isPending}
          />
        </div>

        {/* Personal Data — structured profile facts (G6). User-facing only. */}
        {/* Super-admin, manager and practitioner also see the card (2026-12-31,
            owner request), with View / Replace Resume. The user role keeps
            the plain upload row; company-admin and distributor are unchanged.
            Manager and practitioner reach this component through the shared
            workspace Settings page. */}
        {(role === ROLES.USER || PERSONAL_DATA_RESUME_MANAGER_ROLES.includes(role as string)) && (
          <div data-tour="settings-personal-data">
            <PersonalDataSettings resumeManager={role !== ROLES.USER} />
          </div>
        )}

        {/* Other Assessments — prior DISC / Big Five / MBTI / CliftonStrengths
            entries and report uploads (G6; TDS A1). Every role: each person
            records their own results. The PRISM-replace row inside the card
            stays user-only. Sits between Personal Data and Notifications per
            Option C plan. */}
        <div data-tour="settings-other-assessments">
          <AssessmentsSettings />
        </div>

        {/* Practitioner code (Practitioner Programme PC-1c). A client who signed
            up on their own enters the code their practitioner gave them. User
            role only: clients hold the user role, and this is the one surface
            every user account reaches (their left nav is frozen). Hidden while
            the server's Practitioner Programme switch is off (D9), so nobody is
            shown a card whose every submission would be refused. */}
        {role === ROLES.USER && practitionerProgrammeOn && (
          <div data-tour="settings-practitioner-code">
            <PractitionerCodeCard />
          </div>
        )}

        {/* STUDIO-ACT P4: the accept step for an EXISTING account a practitioner
            emailed (the email carries no link secret). Same audience and switch
            as the code card; renders nothing unless there is an invitation. */}
        {role === ROLES.USER && practitionerProgrammeOn && <PractitionerInvitationsCard />}

        {/* My Workspace — Surveys shared with the user's organization. The
            user-role entry point (the left nav is frozen for that role); also
            shown to super-admin so the owner can see it while testing. */}
        {(role === ROLES.USER || role === ROLES.SUPER_ADMIN) && (
          <div data-tour="settings-surveys">
            <SurveysSettingsCard />
          </div>
        )}

        {/* Reading level (D-15 Q2). The user Settings surface only — same
            audience as Surveys above (super-admin so the owner can test), and
            never the Administration surface. The card renders NOTHING unless
            the server answers enabled: true, matching the Practitioner code
            card's "hidden while the switch is off" pattern. */}
        {(role === ROLES.USER || role === ROLES.SUPER_ADMIN) && surface === "role" && (
          <div data-tour="settings-reading-level">
            <ReadingLevelSlider layout="card" />
          </div>
        )}
        {/* The second "Push Notifications" card was removed here (2026-09-01).
            It rendered a Switch hard-coded `disabled={true}` plus two disabled
            checkboxes, backed by three useState values nothing read and
            nothing persisted — a control that could not be operated and would
            not have done anything if it could. It also duplicated the title of
            the real <NotificationPreferences> card below, so Settings showed
            two "Push Notifications" sections, one of them permanently greyed
            out. The working card is the one below. */}

        {/* Agent Engine Routing — Administration surface only.
            The monolith is deprecated (2026-05-07) and production WS routing
            cannot reach it, so this toggle is an operator diagnostic, not a
            user preference. Gating on role alone was not enough: a super-admin
            opening /settings, /manager/settings etc. still saw it, because
            every role page mounts this same component. */}
        {role === ROLES.SUPER_ADMIN && surface === "administration" && (
          <div data-tour="settings-agent-engine">
            <AgentEngineToggle />
          </div>
        )}

        {/* Memory Retention (super-admin, company-admin, manager) — Term E P3 */}
        {(role === ROLES.SUPER_ADMIN
          || role === ROLES.COMPANY_ADMIN
          || role === ROLES.MANAGER) && (
          <div data-tour="settings-retention">
            <RetentionSettings />
          </div>
        )}

        {/* Default meeting location (MSCH-2): the roles the team scheduler admits.
            The Schedule form pre-fills its Location box from it. */}
        {(role === ROLES.SUPER_ADMIN
          || role === ROLES.COMPANY_ADMIN
          || role === ROLES.MANAGER) && (
          <div data-tour="settings-meeting-location">
            <MeetingLocationSettings />
          </div>
        )}

        {/* Browser Push Notification Preferences */}
        <div data-tour="settings-push-notifications">
          <NotificationPreferences />
        </div>

        {/* Privacy & Data Settings */}
        <div data-tour="settings-privacy">
          <PrivacySettings />
        </div>

        {/* Legal Card */}
        {role === ROLES.USER && (
          <Card className="shadow-sm">
            <CardHeader className="text-left">
              <CardTitle className="text-lg font-semibold">{t("settings.legal", { defaultValue: "Legal" })}</CardTitle>
            </CardHeader>
            <CardContent className="text-left">
              <div>
                <Link to="/terms" className={legalLinkClass}>
                  {t("settings.terms", { defaultValue: "Terms of Use" })}
                </Link>
                <br />
                <Link to="/privacy" className={legalLinkClass}>
                  {t("settings.privacy", { defaultValue: "Privacy Policy" })}
                </Link>
              </div>
            </CardContent>
          </Card>
        )}
    </>
  );

  return isV2 ? (
    <V2Panel>{content}</V2Panel>
  ) : (
    <div className="space-y-4">{content}</div>
  );
}
