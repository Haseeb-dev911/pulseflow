"use client"

import * as React from "react"

export type Theme = "light" | "dark" | "system"
export type ResolvedTheme = "light" | "dark"

const STORAGE_KEY = "pulseflow-theme"
const THEME_EVENT = "pulseflow-theme-change"

interface ThemeContextValue {
  theme: Theme
  resolvedTheme: ResolvedTheme
  setTheme: (theme: Theme) => void
  toggleTheme: () => void
}

const ThemeContext = React.createContext<ThemeContextValue | undefined>(undefined)

function readStoredTheme(fallback: Theme): Theme {
  if (typeof window === "undefined") return fallback
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY)
    if (stored === "light" || stored === "dark" || stored === "system") {
      return stored
    }
  } catch {
    // Ignore storage access errors in restricted contexts.
  }
  return fallback
}

function getSystemTheme(): ResolvedTheme {
  if (typeof window === "undefined") return "light"
  return window.matchMedia("(prefers-color-scheme: dark)").matches
    ? "dark"
    : "light"
}

function resolveTheme(theme: Theme): ResolvedTheme {
  return theme === "system" ? getSystemTheme() : theme
}

function applyThemeToDocument(resolved: ResolvedTheme) {
  const root = document.documentElement
  root.classList.remove("light", "dark")
  root.classList.add(resolved)
  root.style.colorScheme = resolved
}

function subscribeTheme(callback: () => void) {
  const media = window.matchMedia("(prefers-color-scheme: dark)")
  const onStorage = (e: StorageEvent) => {
    if (e.key === null || e.key === STORAGE_KEY) callback()
  }
  window.addEventListener("storage", onStorage)
  window.addEventListener(THEME_EVENT, callback)
  media.addEventListener("change", callback)
  return () => {
    window.removeEventListener("storage", onStorage)
    window.removeEventListener(THEME_EVENT, callback)
    media.removeEventListener("change", callback)
  }
}

export function ThemeProvider({
  children,
  defaultTheme = "system",
}: {
  children: React.ReactNode
  defaultTheme?: Theme
}) {
  const theme = React.useSyncExternalStore(
    subscribeTheme,
    () => readStoredTheme(defaultTheme),
    () => defaultTheme
  )

  const resolvedTheme = React.useSyncExternalStore<ResolvedTheme>(
    subscribeTheme,
    () => resolveTheme(readStoredTheme(defaultTheme)),
    () => (defaultTheme === "dark" ? "dark" : "light")
  )

  React.useEffect(() => {
    applyThemeToDocument(resolvedTheme)
  }, [resolvedTheme])

  const setTheme = React.useCallback((nextTheme: Theme) => {
    try {
      window.localStorage.setItem(STORAGE_KEY, nextTheme)
    } catch {
      // Ignore storage write errors.
    }
    applyThemeToDocument(resolveTheme(nextTheme))
    window.dispatchEvent(new Event(THEME_EVENT))
  }, [])

  const toggleTheme = React.useCallback(() => {
    setTheme(resolvedTheme === "dark" ? "light" : "dark")
  }, [resolvedTheme, setTheme])

  const value = React.useMemo<ThemeContextValue>(
    () => ({
      theme,
      resolvedTheme,
      setTheme,
      toggleTheme,
    }),
    [theme, resolvedTheme, setTheme, toggleTheme]
  )

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
}

export function useTheme(): ThemeContextValue {
  const ctx = React.useContext(ThemeContext)
  if (!ctx) {
    throw new Error("useTheme must be used within a ThemeProvider")
  }
  return ctx
}

/**
 * Inline script run before React hydration to apply the stored or system theme
 * immediately and prevent a light/dark flash on initial load.
 */
export function ThemeScript({ defaultTheme = "system" }: { defaultTheme?: Theme }) {
  const script = `
    (function() {
      try {
        var key = "${STORAGE_KEY}";
        var stored = localStorage.getItem(key);
        var theme = (stored === "light" || stored === "dark" || stored === "system") ? stored : "${defaultTheme}";
        var resolved = theme === "system"
          ? (window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light")
          : theme;
        var root = document.documentElement;
        root.classList.remove("light", "dark");
        root.classList.add(resolved);
        root.style.colorScheme = resolved;
      } catch (e) {}
    })();
  `

  return <script dangerouslySetInnerHTML={{ __html: script }} />
}
