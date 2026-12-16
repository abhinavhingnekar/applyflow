import type { Metadata } from "next";
import { ResumeLibrary } from "@/features/applications/resume-library";

export const metadata: Metadata = { title: "Resume Library" };

export default function ResumesPage() {
  return <ResumeLibrary />;
}
