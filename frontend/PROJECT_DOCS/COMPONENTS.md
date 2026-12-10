# Components Inventory — PulseFlow (`pulseflow-web`)

All paths and exported symbols below are verified against `e:\Arzen\Clickup\pulseflow-web\src\`.

---

## 1. Providers (`src/components/providers/`)

| File | Exported Symbols | Status | Purpose |
| :--- | :--- | :--- | :--- |
| `src/components/providers/theme-provider.tsx` | `ThemeProvider`, `ThemeScript`, `useTheme`, `Theme`, `ResolvedTheme` | `IMPLEMENTED` | Zero-flash light/dark/system theme manager using `useSyncExternalStore`, `localStorage["pulseflow-theme"]`, cross-tab `storage` sync, and OS media listener |
| `src/components/providers/app-providers.tsx` | `AppProviders` | `IMPLEMENTED` | Root client wrapper composing `ThemeProvider`, Radix `TooltipProvider` (`delayDuration={200}`), and Sonner `Toaster` (`position="bottom-right"`, `richColors`, `closeButton`) |

---

## 2. UI Primitives (`src/components/ui/` & `src/lib/`)

Installed via `shadcn/ui` (`4.24.1`, `radix-nova` style) + `radix-ui` (`1.8.4`):

| File | Primary Purpose | Status |
| :--- | :--- | :--- |
| `src/lib/utils.ts` | Re-exports `cn` utility (`cn` package) | `IMPLEMENTED` |
| `src/components/ui/avatar.tsx` | User & workspace avatar with fallback initials | `IMPLEMENTED` |
| `src/components/ui/badge.tsx` | Status, priority, role, and tag pills | `IMPLEMENTED` |
| `src/components/ui/button.tsx` | Primary, secondary, ghost, outline, destructive buttons | `IMPLEMENTED` |
| `src/components/ui/card.tsx` | Surface card container (`CardHeader`, `CardContent`, `CardFooter`) | `IMPLEMENTED` |
| `src/components/ui/checkbox.tsx` | Task completion & bulk-selection checkboxes | `IMPLEMENTED` |
| `src/components/ui/dialog.tsx` | Accessible modals (Quick Create, Global Search) | `IMPLEMENTED` |
| `src/components/ui/dropdown-menu.tsx` | Context menus, Workspace Switcher, Role Switcher, user menu | `IMPLEMENTED` |
| `src/components/ui/input.tsx` | Form text inputs & search inputs | `IMPLEMENTED` |
| `src/components/ui/label.tsx` | Accessible form labels | `IMPLEMENTED` |
| `src/components/ui/select.tsx` | Dropdown selectors (Role, Priority, Status, Timezone) | `IMPLEMENTED` |
| `src/components/ui/separator.tsx` | Horizontal & vertical visual dividers | `IMPLEMENTED` |
| `src/components/ui/sheet.tsx` | Slide-over mobile navigation drawer & future Task Detail Drawer | `IMPLEMENTED` |
| `src/components/ui/skeleton.tsx` | Loading skeleton placeholders | `IMPLEMENTED` |
| `src/components/ui/sonner.tsx` | Styled toast wrapper for `sonner` | `IMPLEMENTED` |
| `src/components/ui/tabs.tsx` | View switcher tabs & Home/Quick Create tabs | `IMPLEMENTED` |
| `src/components/ui/tooltip.tsx` | Hover hints for icon-rail actions and truncated metadata | `IMPLEMENTED` |

---

## 3. Common Components (`src/components/common/`)

| File | Exported Symbols | Status | Purpose |
| :--- | :--- | :--- | :--- |
| `src/components/common/brand-logo.tsx` | `BrandLogo`, `BrandLogoProps` | `IMPLEMENTED` | Consistent PulseFlow mark + wordmark |
| `src/components/common/empty-state.tsx` | `EmptyState`, `EmptyStateProps` | `IMPLEMENTED` | Clean empty-list/module placeholder with optional CTA |
| `src/components/common/error-state.tsx` | `ErrorState`, `ErrorStateProps` | `IMPLEMENTED` | Reusable recoverable error banner/card |
| `src/components/common/loading-skeleton.tsx` | `TaskListSkeleton`, `CardGridSkeleton`, `PageSkeleton`, `ShellLoadingSkeleton` | `IMPLEMENTED` | Hydration & async loading skeletons across root, shell, cards, and task rows |
| `src/components/common/page-header.tsx` | `PageHeader`, `PageHeaderProps` | `IMPLEMENTED` | Standard page title, subtitle, badge, and action slot |
| `src/components/common/theme-toggle.tsx` | `ThemeToggle`, `ThemeToggleProps` | `IMPLEMENTED` | Light / Dark / System theme switcher (`menu` or icon variant) |

---

## 4. Application Layout & Shell (`src/components/layout/`)

| File | Exported Symbols | Status | Purpose |
| :--- | :--- | :--- | :--- |
| `src/components/layout/app-shell.tsx` | `AppShell` | `IMPLEMENTED` | Main authenticated shell composing collapsible `AppSidebar`, mobile `Sheet`, `TopHeader`, `GlobalSearchDialog`, `QuickCreateDialog`, and content viewport |
| `src/components/layout/app-sidebar.tsx` | `AppSidebar`, `AppSidebarProps` | `IMPLEMENTED` | Desktop/mobile sidebar with `WorkspaceSwitcher`, RBAC-filtered nav links, Favorites, Recent Visits, `SpaceTree`, and Quick Create trigger |
| `src/components/layout/top-header.tsx` | `TopHeader`, `TopHeaderProps` | `IMPLEMENTED` | Sticky header with route breadcrumbs, `Ctrl+K` Search trigger, `+` Quick Create, `NotificationsPopover`, `ThemeToggle`, and `UserProfileMenu` |
| `src/components/layout/workspace-switcher.tsx` | `WorkspaceSwitcher`, `WorkspaceSwitcherProps` | `IMPLEMENTED` | Switch active workspace via `useWorkspaceStore` |
| `src/components/layout/global-search-dialog.tsx` | `GlobalSearchDialog`, `GlobalSearchDialogProps` | `IMPLEMENTED` | `Ctrl+K` / `Cmd+K` search across Tasks, Spaces, Folders, Lists, Docs, and Members |
| `src/components/layout/quick-create-dialog.tsx` | `QuickCreateDialog`, `QuickCreateDialogProps`, `QuickCreateTab` | `IMPLEMENTED` | Multi-tab (`task`, `space`, `folder`, `list`) modal creating hierarchy items & tasks in `useWorkspaceStore` |
| `src/components/layout/notifications-popover.tsx` | `NotificationsPopover` | `IMPLEMENTED` | Header bell popover showing unread badge + mark-as-read / mark-all-read actions |
| `src/components/layout/user-profile-menu.tsx` | `UserProfileMenu` | `IMPLEMENTED` | User avatar menu with profile info, embedded `DevRoleSwitcherMenu`, and Sign Out |

---

## 5. Auth & Onboarding Components (`src/features/auth/components/`)

| File | Exported Symbols | Status | Purpose |
| :--- | :--- | :--- | :--- |
| `src/features/auth/components/auth-ui-primitives.tsx` | `PulseFlowBrand`, `AuthThemeToggle`, `PasswordInput`, `FormErrorAlert`, `FieldError` | `IMPLEMENTED` | Shared auth visual primitives and password visibility toggle |
| `src/features/auth/components/dev-user-switcher.tsx` | `DevUserSwitcher` | `IMPLEMENTED` | Quick 5-role dev switcher (`OWNER`, `ADMIN`, `MANAGER`, `MEMBER`, `GUEST`) on login |
| `src/features/auth/components/login-form.tsx` | `LoginForm` | `IMPLEMENTED` | `react-hook-form` + `zod` sign-in form + mock Google sign-in button |
| `src/features/auth/components/signup-form.tsx` | `SignupForm` | `IMPLEMENTED` | `react-hook-form` + `zod` registration form |
| `src/features/auth/components/forgot-password-form.tsx` | `ForgotPasswordForm` | `IMPLEMENTED` | `react-hook-form` + `zod` reset request form |
| `src/features/auth/components/reset-password-form.tsx` | `ResetPasswordForm` | `IMPLEMENTED` | `react-hook-form` + `zod` password reset form |
| `src/features/auth/components/verify-email-card.tsx` | `VerifyEmailCard` | `IMPLEMENTED` | Email verification card with resend & verify actions |
| `src/features/auth/components/accept-invitation-card.tsx` | `AcceptInvitationCard` | `IMPLEMENTED` | Invitation acceptance card with workspace/inviter context |
| `src/features/auth/components/onboarding-wizard.tsx` | `OnboardingWizard` | `IMPLEMENTED` | 4-step workspace onboarding wizard wired to `useWorkspaceStore` & `useAuthStore` |

---

## 6. Navigation & Permissions (`src/features/navigation/` & `src/features/permissions/`)

| File | Exported Symbols | Status | Purpose |
| :--- | :--- | :--- | :--- |
| `src/features/navigation/components/space-tree.tsx` | `SpaceTree`, `SpaceTreeProps` | `IMPLEMENTED` | Expandable `Space -> Folder -> List` (including direct Space-level Lists) sidebar tree, filtering archived/private spaces and offering inline hierarchy actions |
| `src/features/navigation/components/dev-role-switcher-menu.tsx` | `DevRoleSwitcherMenu`, `DevRoleSwitcherMenuProps` | `IMPLEMENTED` | Compact role switcher menu inside `UserProfileMenu` |
| `src/features/navigation/hooks/use-navigation-state.ts` | `useNavigationStore`, `useNavigationState`, `getAppRouteMeta`, `APP_NAV_ITEMS` | `IMPLEMENTED` | Persisted sidebar collapse, expanded spaces/folders, favorites, recents, and RBAC-filtered nav state (consolidated onto `PRIMARY_NAV_ITEMS` from `src/config/navigation.ts`) |
| `src/features/permissions/permissions.ts` | `ALL_ROLES`, `ROLE_LABELS`, `ROLE_DESCRIPTIONS`, `ROLE_PERMISSIONS`, `resolveEffectiveRole`, `can`, `canAny`, `canAll`, `getRolePermissions`, `PermissionSubject` | `IMPLEMENTED` | Centralized 5-role RBAC permission matrix and evaluators |
| `src/features/permissions/use-permission.ts` | `useRole`, `usePermission`, `usePermissionCheck` | `IMPLEMENTED` | Reactive RBAC hooks reading active user/workspace role |
| `src/features/permissions/permission-guard.tsx` | `PermissionGuard`, `PermissionGuardProps` | `IMPLEMENTED` | Declarative guard (`mode: "hide" \| "disable"`) |

---

## 7. Workspace Hierarchy (`src/features/spaces/components/`)

| File | Exported Symbols | Status | Purpose |
| :--- | :--- | :--- | :--- |
| `src/features/spaces/components/hierarchy-workspace.tsx` | `HierarchyWorkspace` | `IMPLEMENTED` | Complete Phase 05 Workspace/Space/Folder/List explorer, Structure/Members/Statuses/Archive tabs, move List between Folder & Space root, and RBAC-gated CRUD |
| `src/features/spaces/components/hierarchy-dialogs.tsx` | `WorkspaceFormDialog`, `SpaceFormDialog`, `FolderFormDialog`, `ListFormDialog`, `DeleteHierarchyDialog`, `HIERARCHY_COLORS`, `SPACE_ICONS` | `IMPLEMENTED` | `react-hook-form` + `zod` validated CRUD modals and safe delete confirmation (optionally preserving Folder Lists at Space root) |
| `src/features/spaces/components/space-members-panel.tsx` | `SpaceMembersPanel`, `SpaceMembersPanelProps` | `IMPLEMENTED` | Public/Private Space toggle and Space member add/remove management |
| `src/features/spaces/components/space-customization-panel.tsx` | `SpaceCustomizationPanel`, `SpaceCustomizationPanelProps` | `IMPLEMENTED` | Custom Workflow Statuses & Custom Fields (`TEXT`, `NUMBER`, `DROPDOWN`, `DATE`, `CHECKBOX`, `URL`, `CURRENCY`) CRUD |
