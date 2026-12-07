import { useEffect, useState } from "react";

type Theme = "light" | "dark";

const storageKey = "interview-tracker-theme";
const systemPreference = "(prefers-color-scheme: dark)";

export function initialTheme(): Theme {
  let saved: string | null = null;
  try {
    saved = localStorage.getItem(storageKey);
  } catch {
    // System color preference remains available when storage is blocked.
  }
  if (saved === "light" || saved === "dark") return saved;
  return window.matchMedia(systemPreference).matches ? "dark" : "light";
}

export function useWorkspaceTheme() {
  const [theme, setTheme] = useState(initialTheme);

  useEffect(() => {
    const preference = window.matchMedia(systemPreference);
    const updateTheme = () => setTheme(initialTheme());
    preference.addEventListener("change", updateTheme);
    window.addEventListener("storage", updateTheme);
    return () => {
      preference.removeEventListener("change", updateTheme);
      window.removeEventListener("storage", updateTheme);
    };
  }, []);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  function toggleTheme() {
    const next = theme === "dark" ? "light" : "dark";
    try {
      localStorage.setItem(storageKey, next);
    } catch {
      // Apply the theme for the current session.
    }
    setTheme(next);
  }

  return [theme, toggleTheme] as const;
}
