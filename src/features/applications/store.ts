"use client";

import { useEffect, useSyncExternalStore } from "react";
import { readStorage, subscribeToStorage, writeStorage } from "@/lib/browser-store";
import type { Application } from "./model";
import { sampleApplications } from "./sample-data";

const key = "applyflow.applications.v1";
const empty: readonly Application[] = [];
let cachedValue: readonly Application[] = empty;
let cachedRaw: string | null | undefined;
let samples: Application[] | undefined;

export function getApplications(): readonly Application[] {
  const raw = readStorage(key);
  if (raw === cachedRaw) return cachedValue;
  cachedRaw = raw;
  if (raw !== null) {
    try {
      const parsed: unknown = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        cachedValue = parsed;
        return cachedValue;
      }
    } catch {
      // Recover with the starter records if storage contains malformed JSON.
    }
  }
  cachedValue = samples ??= sampleApplications();
  return cachedValue;
}

export function useApplications() {
  return useSyncExternalStore(subscribeToStorage, getApplications, () => empty);
}

export function useSeedApplications() {
  useEffect(() => {
    if (readStorage(key) === null) writeStorage(key, JSON.stringify(getApplications()));
  }, []);
}

export function saveApplication(application: Application) {
  const applications = getApplications();
  const updated = applications.some(({ id }) => id === application.id)
    ? applications.map((existing) => existing.id === application.id ? application : existing)
    : [application, ...applications];
  return writeStorage(key, JSON.stringify(updated));
}

export function removeApplication(id: string) {
  return writeStorage(key, JSON.stringify(getApplications().filter((application) => application.id !== id)));
}
