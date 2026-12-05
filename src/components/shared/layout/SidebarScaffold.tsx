import { useTranslation } from "react-i18next";
import React from "react";
import {
  SidebarProvider,
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarHeader as SidebarSectionHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuAction,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
  SidebarSeparator,
  SidebarTrigger,
} from "@/components/ui/sidebar";
import { ROUTES, STORAGE_KEYS } from "@/constants/routes";
import { useSidebar } from "@/context/sidebar-context";
import { getUIFlag, getUIFlagMap, setUIFlag, setUIFlagMapEntry } from "@/lib/storage";
import { useNavigate, useLocation } from "react-router-dom";
import { ChevronDown, ChevronRight, Lock, LogOut, Menu } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import UserTopHeader from "@/components/shared/UserTopHeader";
import { navLabelKey, translateNavLabel } from "@/components/shared/layout/navLabels";
import ConfirmDialog from "@/components/shared/ConfirmDialog";
import { useAuth } from "@/context/useAuth";
import IgThemeApplier from "@/components/shared/theme/IgThemeApplier";
import VoiceDeskWidget from "@/components/shared/VoiceDeskWidget";
import { SupportAgentProvider } from "@/context/SupportAgentProvider";
import SupportAgentLauncher from "@/components/support/SupportAgentLauncher";
import { BroadcastAlertBanner } from "@/components/shared/BroadcastAlertBanner";
import { useNotificationToasts } from "@/hooks/useNotificationInbox";
import { isItemActive } from "./navActive";

export type NavItemDef = {
  to: string;
  label: string;
  icon: React.ComponentType<React.SVGProps<SVGSVGElement>>;
  /**
   * Optional route state forwarded to react-router on navigation.
   * Used e.g. by the "Chat with Meridian" nav entry to pass
   * `{ autoLoadPrism: true }` so MeridianChat auto-attaches the
   * user's most recent PRISM CSV on mount.
   */
  state?: Record<string, unknown>;
  /**
   * Visible but not usable — the item renders greyed out with a lock and does
   * not navigate. Used for verticals the user has no entitlement for: the
   * catalogue stays discoverable and the gate is legible rather than invisible.
   */
  disabled?: boolean;
  /**
   * Why the item is disabled, shown as its hover title. Defaults to the
   * entitlement wording ("not included in your plan"), which was the only
   * reason an item could be locked until 2026-08-04. Items switched off for
   * other reasons must set this — otherwise the menu tells the user something
   * untrue about their plan.
   */
  disabledReason?: string;
  /**
   * Treat the item as active for any route under this prefix, instead of only
   * on an exact `to` match. A vertical's launcher entry links to its *home*
   * page, so without this it stops looking active the moment you navigate to
   * any other page inside that vertical.
   */
  activePrefix?: string;
  /**
   * RM-7 (2026-11-26): also active on each of these pages and the pages under
   * them. For a row that stands for several pages with no common prefix (a
   * Talent Studio stage, whose tabs are pages under different addresses).
   * Optional and unset by default: a row without it is active exactly as before.
   */
  activePaths?: readonly string[];
  /**
   * D-23: never active on these pages (or under them) even when `activePrefix`
   * or `activePaths` match. For a row whose prefix covers a page that another
   * row of the same menu owns (Role Blueprints vs Candidates / Insights), so
   * one page lights one row. Unset by default: a row without it is unchanged.
   */
  activeExcept?: readonly string[];
  /**
   * Nested entries, rendered indented under this item (2026-09-23, request:
   * "Career Studio" and "Interview Studio" as menu items that hold their own
   * links). A parent with `to` set is itself a link — clicking it navigates
   * AND opens the group; the chevron alone toggles. A parent with `to: ""` is
   * a pure group: the row only toggles. The group opens by itself whenever a
   * child is the active route, so a deep link never lands in a closed group.
   * Children are hidden in the icon rail, like section headers.
   */
  children?: NavItemDef[];
  /**
   * HOME-9 (2026-12-05): a one-line description of where the row goes, shown as
   * its hover title and announced as its accessible description. Painted
   * through `shellUi` `nav.descriptions.<label key>` with this English as the
   * default. Optional and unset by default: a row without it renders exactly as
   * before (no title unless disabled, no description element).
   */
  description?: string;
  /**
   * HOME-9: for a row with `children`, also open the group while the row ITSELF
   * is the active page (not only while a child is). Optional and unset by
   * default: a group without it opens exactly as before.
   */
  expandWhenActive?: boolean;
};

export type NavSectionDef = {
  label: string;
  items: NavItemDef[];
  /** Render as a clickable header, starting CLOSED. */
  defaultCollapsed?: boolean;
  /**
   * Render as a clickable header starting OPEN. `defaultCollapsed` already
   * implies collapsible-and-closed; this is the other half — used by the active
   * vertical's sub-nav, which opens on arrival but can still be rolled up.
   * Ignored when `defaultCollapsed` is true.
   */
  collapsible?: boolean;
  /**
   * RM-8 (O-RM4W-a, 2026-11-26): render this section in the sidebar footer,
   * above Logout, outside the scrolling menu, so it stays in view however long
   * the menu is (the Settings / Help & Support footer sat below the fold at
   * 1440×729). Opt-in and off by default: a section without it renders exactly
   * where and how it did before. A pinned section is a plain group (no header,
   * no collapse).
   */
  pinned?: boolean;
};

export type SidebarScaffoldProps = {
  navItems: NavItemDef[];
  /** Optional grouped sections — if provided, navItems is ignored */
  navSections?: NavSectionDef[];
  children: React.ReactNode;
  className?: string;
  expandOnPath?: string;
  renderAfterContent?: React.ReactNode;
  /**
   * Start with the nav rail collapsed regardless of the stored preference —
   * for content-dense pages that want the width (Meridian Chat). The forced
   * state is not persisted, so other pages keep the user's own setting.
   */
  collapseOnMount?: boolean;
};

/** True when the current page is one of the section's items, or a child of one. */
function sectionHoldsActiveRoute(pathname: string, section: Pick<NavSectionDef, "items">): boolean {
  return section.items.some(
    (item) => isItemActive(pathname, item) || (item.children ?? []).some((c) => isItemActive(pathname, c)),
  );
}

/** A nested entry: same lock / active semantics as {@link NavItem}, rendered in the sub-menu. */
function NavSubItem({ to, icon: Icon, label: rawLabel, state, disabled, disabledReason, activePrefix, activePaths, activeExcept }: NavItemDef) {
  const { t } = useTranslation("shellUi");
  const label = translateNavLabel(t, "items", rawLabel);
  const navigate = useNavigate();
  const location = useLocation();
  const isActive = isItemActive(location.pathname, { to, activePrefix, activePaths, activeExcept });
  return (
    <SidebarMenuSubItem>
      <SidebarMenuSubButton
        asChild
        isActive={!disabled && isActive}
        aria-disabled={disabled || undefined}
        className={cn(
          "cursor-pointer",
          disabled && "!text-ig-nav-fg/40 [&>svg]:!text-ig-nav-fg/40 cursor-not-allowed hover:!bg-transparent",
        )}
      >
        <button
          type="button"
          aria-label={label}
          title={disabled ? disabledReason ?? t("sidebar.notInPlan", { defaultValue: "{{label}} — not included in your plan", label: label }) : undefined}
          onClick={() => {
            if (disabled) return;
            navigate(to, state ? { state } : undefined);
          }}
        >
          <Icon className="shrink-0" />
          <span>{label}</span>
          {disabled && <Lock className="ms-auto size-3.5 shrink-0 opacity-60" />}
        </button>
      </SidebarMenuSubButton>
    </SidebarMenuSubItem>
  );
}

function NavItem({ to, icon: Icon, label: rawLabel, state, disabled, disabledReason, activePrefix, activePaths, activeExcept, children, expandOnPath, description: rawDescription, expandWhenActive }: NavItemDef & { expandOnPath?: string }) {
  const { t } = useTranslation("shellUi");
  const label = translateNavLabel(t, "items", rawLabel);
  const navigate = useNavigate();
  const location = useLocation();
  const { open, setOpen } = useSidebar();
  const descriptionId = React.useId();
  // HOME-9: only a row that declares a description gets a title / description.
  // Same miss rule as translateNavLabel: an unresolved key paints the English.
  const descriptionKey = navLabelKey("descriptions", rawLabel);
  const translatedDescription = rawDescription ? t(descriptionKey, { defaultValue: rawDescription }) : undefined;
  const description = rawDescription
    ? typeof translatedDescription === "string" && translatedDescription && translatedDescription !== descriptionKey
      ? translatedDescription
      : rawDescription
    : undefined;
  const isActive = isItemActive(location.pathname, { to, activePrefix, activePaths, activeExcept });
  const hasChildren = !!children && children.length > 0;
  const childActive =
    hasChildren && (children.some((c) => isItemActive(location.pathname, c)) || (!!expandWhenActive && isActive));
  const [groupOpen, setGroupOpen] = React.useState(childActive);
  React.useEffect(() => {
    if (childActive) setGroupOpen(true);
  }, [childActive]);
  const describedBy = description ? descriptionId : undefined;
  const descriptionNode = description ? (
    <span id={descriptionId} className="sr-only">
      {description}
    </span>
  ) : null;
  const activeClasses = "cursor-pointer !bg-ig-nav-active !text-ig-nav-active-fg [&>svg]:!text-ig-nav-active-fg";
  const inactiveClasses = "cursor-pointer !bg-transparent !text-ig-nav-fg [&>svg]:!text-ig-nav-fg glow-border-hover";
  // Locked (no entitlement): still listed so the catalogue is discoverable, but
  // greyed, non-navigating, and announced as disabled to assistive tech.
  const lockedClasses =
    "!bg-transparent !text-ig-nav-fg/40 [&>svg]:!text-ig-nav-fg/40 cursor-not-allowed hover:!bg-transparent";
  if (hasChildren) {
    const Chevron = groupOpen ? ChevronDown : ChevronRight;
    return (
      <SidebarMenuItem>
        <SidebarMenuButton
          isActive={isActive}
          aria-expanded={groupOpen}
          onClick={() => {
            if (to) {
              setGroupOpen(true);
              navigate(to, state ? { state } : undefined);
            } else {
              setGroupOpen((v) => !v);
            }
          }}
          aria-label={label}
          title={description}
          aria-describedby={describedBy}
          className={cn("py-2.5", isActive ? activeClasses : inactiveClasses)}
        >
          <Icon className="shrink-0 " />
          <span>{label}</span>
        </SidebarMenuButton>
        {descriptionNode}
        <SidebarMenuAction
          aria-label={groupOpen ? t("sidebar.collapse", { defaultValue: "Collapse {{label}}", label: label }) : t("sidebar.expand", { defaultValue: "Expand {{label}}", label: label })}
          aria-expanded={groupOpen}
          onClick={(e) => {
            e.stopPropagation();
            setGroupOpen((v) => !v);
          }}
          className="group-data-[collapsible=icon]:hidden"
        >
          <Chevron className="size-3.5" />
        </SidebarMenuAction>
        {groupOpen && (
          <SidebarMenuSub>
            {children.map((child) => (
              <NavSubItem key={child.to || child.label} {...child} />
            ))}
          </SidebarMenuSub>
        )}
      </SidebarMenuItem>
    );
  }

  return (
    <SidebarMenuItem>
      <SidebarMenuButton
        isActive={!disabled && isActive}
        disabled={disabled}
        aria-disabled={disabled || undefined}
        title={disabled ? disabledReason ?? t("sidebar.notInPlan", { defaultValue: "{{label}} — not included in your plan", label: label }) : description}
        aria-describedby={describedBy}
        onClick={() => {
          if (disabled) return;
          if (expandOnPath && to === expandOnPath && !open) {
            setOpen(true);
          }
          navigate(to, state ? { state } : undefined);
        }}
        aria-label={label}
        className={cn("py-2.5", disabled ? lockedClasses : isActive ? activeClasses : inactiveClasses)}
      >
        <Icon className="shrink-0 " />
        <span>{label}</span>
        {disabled && (
          <Lock className="ms-auto size-3.5 shrink-0 opacity-60 group-data-[collapsible=icon]:hidden" />
        )}
      </SidebarMenuButton>
      {descriptionNode}
    </SidebarMenuItem>
  );
}

function CollapsibleNavSection({
  section,
  showSeparator,
  expandOnPath,
}: {
  section: NavSectionDef;
  showSeparator: boolean;
  expandOnPath?: string;
}) {
  const { t } = useTranslation("shellUi");
  const location = useLocation();
  // The page you are on is in this section: open it, whatever was saved, so a
  // deep link or a click from another group never lands with nothing
  // highlighted. Not saved — arriving somewhere is not a preference.
  const holdsActive = sectionHoldsActiveRoute(location.pathname, section);
  // Otherwise the user's last choice for this label in this browser, else the
  // default. `defaultCollapsed` wins over `collapsible`: closed vs open. The
  // state has to live in storage because every page mounts its own layout, so
  // this component remounts on every navigation (CSA 2026-10-12, F5).
  const [open, setOpen] = React.useState(() => {
    if (holdsActive) return true;
    const saved = section.label ? getUIFlagMap(STORAGE_KEYS.UI_NAV_SECTIONS_OPEN)[section.label] : undefined;
    return saved ?? !section.defaultCollapsed;
  });
  React.useEffect(() => {
    if (holdsActive) setOpen(true);
  }, [holdsActive]);
  const toggle = () => {
    const next = !open;
    setOpen(next);
    // Keyed by label, which SidebarScaffold already requires to be unique; an
    // unlabelled group never reaches here (it renders as a plain group).
    if (section.label) setUIFlagMapEntry(STORAGE_KEYS.UI_NAV_SECTIONS_OPEN, section.label, next);
  };
  const Chevron = open ? ChevronDown : ChevronRight;
  return (
    <SidebarGroup>
      <button
        type="button"
        onClick={toggle}
        aria-expanded={open}
        className="w-full flex items-center justify-between px-3 pt-3 pb-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground hover:text-foreground transition-colors group-data-[collapsible=icon]:hidden"
      >
        <span>{translateNavLabel(t, "sections", section.label)}</span>
        <Chevron className="size-3.5 shrink-0" />
      </button>
      {open && (
        <SidebarGroupContent>
          <SidebarMenu>
            {section.items.map((item) => (
              <NavItem key={item.to || item.label} {...item} expandOnPath={expandOnPath} />
            ))}
          </SidebarMenu>
        </SidebarGroupContent>
      )}
      {showSeparator && <SidebarSeparator className="!w-[80%] mx-auto my-2" />}
    </SidebarGroup>
  );
}

function MobileMenuTrigger() {
  const { t } = useTranslation("shellUi");
  const { toggleSidebar, isMobile } = useSidebar();
  if (!isMobile) return null;
  return (
    <Button
      variant="ghost"
      size="icon"
      onClick={toggleSidebar}
      aria-label={t("sidebar.openMenu", { defaultValue: "Open menu" })}
      className="md:hidden size-11 shrink-0"
    >
      <Menu className="size-5" />
    </Button>
  );
}

function SidebarOpenObserver({ skipFirstWrite }: { skipFirstWrite?: boolean }) {
  const { open } = useSidebar();
  // When a page force-collapses the sidebar on mount (`collapseOnMount`), the
  // forced state is a per-page presentation choice, NOT a preference change —
  // persisting it would leave every other page collapsed too. Skip that first
  // write; any subsequent toggle IS the user's intent and persists normally.
  const skipped = React.useRef(!skipFirstWrite);
  React.useEffect(() => {
    if (typeof window === 'undefined') return;
    if (!skipped.current) {
      skipped.current = true;
      return;
    }
    setUIFlag(STORAGE_KEYS.UI_SIDEBAR_OPEN, open);
  }, [open]);
  return null;
}

export default function SidebarScaffold({ navItems, navSections, children, className, expandOnPath, renderAfterContent, collapseOnMount }: SidebarScaffoldProps) {
  const [initialSidebarOpen] = React.useState(() => {
    if (collapseOnMount) return false;
    if (typeof window === 'undefined') return true;
    return getUIFlag(STORAGE_KEYS.UI_SIDEBAR_OPEN);
  });
  const { t } = useTranslation("shellUi");
  const { logout, user } = useAuth();
  // RM-8: pinned sections leave the scrolling menu for the footer. With none
  // pinned, `scrollingSections` is navSections itself, so the menu renders
  // exactly as before (same elements, same separators).
  const pinnedSections = navSections?.filter((s) => s.pinned) ?? [];
  const scrollingSections = pinnedSections.length && navSections ? navSections.filter((s) => !s.pinned) : navSections;
  const navigate = useNavigate();
  // Toast on newly-arrived broadcast alerts (mounted once, app-wide).
  useNotificationToasts();
  return (
    // HELP-1: UserTopHeader (rendered below, inside this provider) carries the
    // Help & Support button between language and bell from `sm` up; the
    // floating button is rendered by hand below, for phones only.
    <SupportAgentProvider userLabel={user?.name || undefined} showLauncher={false}>
    <SidebarProvider defaultOpen={initialSidebarOpen}>
      <Sidebar collapsible="icon" variant="sidebar" side="left" data-tour="nav">
        <SidebarOpenObserver skipFirstWrite={collapseOnMount} />
        <SidebarSectionHeader className="h-14 px-2 mt-2 flex items-center gap-2 justify-between">
          <button
            type="button"
            onClick={() => navigate(ROUTES.HOME)}
            aria-label={t("sidebar.goHome", { defaultValue: "Go to home" })}
            className="flex items-center gap-2 min-w-0 mr-auto hover:opacity-80 transition-opacity"
          >
            <img src="/Icon-Dark.svg" alt="InspiresGenius" className="ig-rail-logo size-8" />
            <span className="font-semibold tracking-tight truncate group-data-[collapsible=icon]:hidden">inspiresgenius</span>
          </button>
          <SidebarTrigger className="shrink-0" />
        </SidebarSectionHeader>
        <SidebarContent>
          {scrollingSections ? (
            scrollingSections.map((section, si) => {
              const showSeparator = si < scrollingSections.length - 1;
              if (section.defaultCollapsed || section.collapsible) {
                return (
                  <CollapsibleNavSection
                    key={section.label}
                    section={section}
                    showSeparator={showSeparator}
                    expandOnPath={expandOnPath}
                  />
                );
              }
              return (
                <SidebarGroup key={section.label || `group-${si}`}>
                  {section.label && (
                    // Hidden in icon mode, same as CollapsibleNavSection's
                    // header — otherwise the label clips to "MY WOR" / "VERT"
                    // in the 48px rail. Newly load-bearing: Meridian Chat now
                    // opens with the rail collapsed.
                    <div className="px-3 pt-3 pb-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground group-data-[collapsible=icon]:hidden">
                      {translateNavLabel(t, "sections", section.label)}
                    </div>
                  )}
                  <SidebarGroupContent>
                    <SidebarMenu>
                      {section.items.map((item) => (
                        <NavItem key={item.to || item.label} {...item} expandOnPath={expandOnPath} />
                      ))}
                    </SidebarMenu>
                  </SidebarGroupContent>
                  {showSeparator && (
                    <SidebarSeparator className="!w-[80%] mx-auto my-2" />
                  )}
                </SidebarGroup>
              );
            })
          ) : (
            <SidebarGroup>
              <SidebarGroupContent className="mt-2">
                <SidebarMenu>
                  {navItems.map((item) => (
                    <NavItem key={item.to || item.label} {...item} expandOnPath={expandOnPath} />
                  ))}
                </SidebarMenu>
              </SidebarGroupContent>
            </SidebarGroup>
          )}
        </SidebarContent>
        <SidebarSeparator className="!w-[80%]" />
        <SidebarFooter>
          {pinnedSections.map((section, pi) => (
            <SidebarMenu key={section.label || `pinned-${pi}`} data-testid="sidebar-pinned-section">
              {section.items.map((item) => (
                <NavItem key={item.to || item.label} {...item} expandOnPath={expandOnPath} />
              ))}
            </SidebarMenu>
          ))}
          <SidebarMenu>
            <SidebarMenuItem>
              <ConfirmDialog
                title={t("sidebar.logoutTitle", { defaultValue: "Log out" })}
                description={t("sidebar.logoutDescription", { defaultValue: "Are you sure you want to log out?" })}
                confirmText={t("sidebar.logoutConfirm", { defaultValue: "Log out" })}
                onConfirm={logout}
                trigger={
                  <SidebarMenuButton asChild>
                    <Button variant="ghost" className="w-full justify-start" type="button">
                      <LogOut className="mr-2 size-4" /> {t("sidebar.logout", { defaultValue: "Logout" })}
                    </Button>
                  </SidebarMenuButton>
                }
              />
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarFooter>
      </Sidebar>
      {/* The warm tan (#FBF7F0) was HomeV2's own page background; as of
          2026-08-06 it is the app background for every page rendered through
          this scaffold, on request. Applied here rather than page-by-page so a
          new page inherits it instead of quietly shipping on white.
          HomeV2's own wrapper was removed at the same time — nesting the same
          colour twice just paid for an extra rounded box. */}
      <SidebarInset className={cn("bg-ig-page", className)}>
        {/* Opaque (RWO8-F3, 2026-11-04): at 80% the page showed through on
            every page as it scrolled under. Same token as the SidebarInset it sits in, so
            the header matches the page in every theme. */}
        <div className="sticky top-0 z-20 bg-ig-page">
          <div className="h-14 flex items-center gap-2 px-3">
            <MobileMenuTrigger />
            <UserTopHeader />
          </div>
          <BroadcastAlertBanner />
        </div>
        <div className="flex-1 p-4 md:p-6">{children}</div>
        {renderAfterContent}
        <VoiceDeskWidget userId={user?.id} role={user?.role as string | undefined} />
        {/* HELP-1: phones keep the floating button (the header copy is
            `hidden sm:flex`, so exactly one shows at any width). */}
        <SupportAgentLauncher className="sm:hidden" />
        <IgThemeApplier />
      </SidebarInset>
    </SidebarProvider>
    </SupportAgentProvider>
  );
}
