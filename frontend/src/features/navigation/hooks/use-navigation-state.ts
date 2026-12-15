"use client";

import { useMemo } from "react";
import { create } from "zustand";
import { createJSONStorage, persist, type StateStorage } from "zustand/middleware";
import {
  type NavIconName,
  type NavItem,
  type NavSection,
  PRIMARY_NAV_ITEMS,
} from "@/config/navigation";
import { usePermissionCheck } from "@/features/permissions";

export type AppNavSection = NavSection;
export type AppNavIconName = NavIconName;
export type AppNavItem = NavItem;
export const APP_NAV_ITEMS = PRIMARY_NAV_ITEMS;

export interface FavoriteNavItem {
  id: string;
  type: "SPACE" | "LIST" | "DOC" | "ROUTE";
  label: string;
  href: string;
  color?: string;
}

export interface RecentVisitItem {
  id: string;
  label: string;
  href: string;
  category: string;
  visitedAt: string;
}

const DEFAULT_FAVORITES: FavoriteNavItem[] = [
  {
    id: "lst-api-gateway",
    type: "LIST",
    label: "API Gateway v2",
    href: "/spaces?spaceId=sp-engineering&listId=lst-api-gateway",
    color: "#6366F1",
  },
  {
    id: "sp-design",
    type: "SPACE",
    label: "Design Systems",
    href: "/spaces?spaceId=sp-design",
    color: "#EC4899",
  },
  {
    id: "doc-1",
    type: "DOC",
    label: "RBAC & Security Architecture",
    href: "/docs?docId=doc-1",
    color: "#10B981",
  },
];

const DEFAULT_RECENTS: RecentVisitItem[] = [
  {
    id: "/home",
    label: "Home",
    href: "/home",
    category: "Workspace",
    visitedAt: "2026-12-10T16:00:00.000Z",
  },
  {
    id: "/spaces?spaceId=sp-engineering&listId=lst-rbac-security",
    label: "Auth & RBAC Hardening",
    href: "/spaces?spaceId=sp-engineering&listId=lst-rbac-security",
    category: "List",
    visitedAt: "2026-12-10T15:30:00.000Z",
  },
  {
    id: "/dashboards",
    label: "Dashboards",
    href: "/dashboards",
    category: "Analytics",
    visitedAt: "2026-12-10T14:15:00.000Z",
  },
];

const noopStorage: StateStorage = {
  getItem: () => null,
  setItem: () => undefined,
  removeItem: () => undefined,
};

function getBrowserStorage(): StateStorage {
  if (typeof window === "undefined") return noopStorage;
  return window.localStorage;
}

interface NavigationStoreState {
  sidebarCollapsed: boolean;
  expandedSpaceIds: string[];
  expandedFolderIds: string[];
  favorites: FavoriteNavItem[];
  recentVisits: RecentVisitItem[];

  setSidebarCollapsed: (collapsed: boolean) => void;
  toggleSidebar: () => void;
  toggleSpace: (spaceId: string) => void;
  expandSpace: (spaceId: string) => void;
  toggleFolder: (folderId: string) => void;
  toggleFavorite: (item: FavoriteNavItem) => boolean;
  recordVisit: (item: Omit<RecentVisitItem, "visitedAt">) => void;
}

export const useNavigationStore = create<NavigationStoreState>()(
  persist(
    (set, get) => ({
      sidebarCollapsed: false,
      expandedSpaceIds: ["sp-engineering", "sp-growth"],
      expandedFolderIds: ["fld-q4-platform", "fld-q4-campaigns"],
      favorites: DEFAULT_FAVORITES,
      recentVisits: DEFAULT_RECENTS,

      setSidebarCollapsed: (collapsed) => set({ sidebarCollapsed: collapsed }),
      toggleSidebar: () =>
        set((state) => ({ sidebarCollapsed: !state.sidebarCollapsed })),

      toggleSpace: (spaceId) =>
        set((state) => {
          const exists = state.expandedSpaceIds.includes(spaceId);
          return {
            expandedSpaceIds: exists
              ? state.expandedSpaceIds.filter((id) => id !== spaceId)
              : [...state.expandedSpaceIds, spaceId],
          };
        }),

      expandSpace: (spaceId) =>
        set((state) =>
          state.expandedSpaceIds.includes(spaceId)
            ? state
            : { expandedSpaceIds: [...state.expandedSpaceIds, spaceId] }
        ),

      toggleFolder: (folderId) =>
        set((state) => {
          const exists = state.expandedFolderIds.includes(folderId);
          return {
            expandedFolderIds: exists
              ? state.expandedFolderIds.filter((id) => id !== folderId)
              : [...state.expandedFolderIds, folderId],
          };
        }),

      toggleFavorite: (item) => {
        const exists = get().favorites.some((fav) => fav.id === item.id);
        set((state) => ({
          favorites: exists
            ? state.favorites.filter((fav) => fav.id !== item.id)
            : [item, ...state.favorites].slice(0, 8),
        }));
        return !exists;
      },

      recordVisit: (item) =>
        set((state) => {
          const filtered = state.recentVisits.filter((v) => v.id !== item.id);
          return {
            recentVisits: [
              { ...item, visitedAt: new Date().toISOString() },
              ...filtered,
            ].slice(0, 5),
          };
        }),
    }),
    {
      name: "pulseflow-nav-state",
      storage: createJSONStorage(getBrowserStorage),
    }
  )
);

export function useNavigationState() {
  const { role, can } = usePermissionCheck();
  const store = useNavigationStore();

  const visibleNavItems = useMemo(
    () =>
      APP_NAV_ITEMS.filter((item) => can(item.requiredPermission)),
    [can]
  );

  const navWithAccess = useMemo(
    () =>
      APP_NAV_ITEMS.map((item) => ({
        ...item,
        allowed: can(item.requiredPermission),
      })),
    [can]
  );

  const isFavorite = (id: string) =>
    store.favorites.some((fav) => fav.id === id);

  return {
    ...store,
    role,
    visibleNavItems,
    navWithAccess,
    isFavorite,
  };
}

export function getAppRouteMeta(pathname: string): AppNavItem | undefined {
  return APP_NAV_ITEMS.find(
    (item) => pathname === item.href || pathname.startsWith(`${item.href}/`)
  );
}
