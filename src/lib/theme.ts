"use client";

import { useSyncExternalStore } from "react";
import { readStorage, subscribeToStorage, writeStorage } from "./browser-store";

export const themeKey = "applyflow.theme";
export type Theme = "system" | "light" | "dark";

export function getTheme(): Theme {
  const theme = readStorage(themeKey);
  return theme === "light" || theme === "dark" ? theme : "system";
}

export function useTheme() {
  return useSyncExternalStore(subscribeToStorage, getTheme, (): Theme => "system");
}

export function setTheme(theme: Theme) {
  if (!writeStorage(themeKey, theme)) return false;
  document.documentElement.dataset.theme = theme;
  return true;
}
