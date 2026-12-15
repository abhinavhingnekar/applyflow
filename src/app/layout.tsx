import type { Metadata } from "next";
import { Workspace } from "@/components/workspace";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "ApplyFlow", template: "%s | ApplyFlow" },
  description: "Track job applications, resume versions, and follow-ups in one workspace.",
};

const initializeTheme = `try {
  var theme = localStorage.getItem("applyflow.theme");
  if (theme === "light" || theme === "dark") document.documentElement.dataset.theme = theme;
} catch {}`;

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: initializeTheme }} /></head>
      <body><Workspace>{children}</Workspace></body>
    </html>
  );
}
