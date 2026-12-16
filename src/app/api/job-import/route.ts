import { createImportHandler } from "@/features/job-import/server/route-handler";

export const runtime = "nodejs";

export const POST = createImportHandler();
