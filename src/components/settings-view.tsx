"use client";

import { useState } from "react";
import { Monitor, Moon, Sun } from "lucide-react";
import { setTheme, useTheme } from "@/lib/theme";
import { PageHeading } from "./page-heading";

const options = [
  { theme: "system", label: "System", description: "Use your device setting", icon: Monitor },
  { theme: "light", label: "Light", description: "Use the light palette", icon: Sun },
  { theme: "dark", label: "Dark", description: "Use the dark palette", icon: Moon },
] as const;

export function SettingsView() {
  const theme = useTheme();
  const [error, setError] = useState(false);
  return (
    <>
      <PageHeading title="Settings" description="Manage your workspace preferences." />
      <section id="appearance" className="panel settings-panel" aria-labelledby="appearance-heading">
        <div className="panel-header"><div><h2 id="appearance-heading">Appearance</h2><p>Choose how ApplyFlow looks on this device.</p></div></div>
        <fieldset className="theme-options">
          <legend className="sr-only">Color theme</legend>
          {options.map(({ theme: value, label, description, icon: Icon }) => (
            <label className="theme-option" key={value}>
              <Icon size={21} strokeWidth={1.8} />
              <span><strong>{label}</strong><small>{description}</small></span>
              <input type="radio" name="theme" value={value} checked={theme === value}
                onChange={() => setError(!setTheme(value))} />
            </label>
          ))}
          {error && <p className="form-error field-wide" role="alert">The browser could not save your appearance preference.</p>}
        </fieldset>
      </section>
      <section className="panel settings-panel" aria-labelledby="storage-heading">
        <div className="panel-header"><div><h2 id="storage-heading">Browser storage</h2>
          <p>Applications and preferences are saved in this browser. Clearing this site’s browser data resets the workspace.</p></div></div>
      </section>
    </>
  );
}
