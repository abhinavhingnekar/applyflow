import { fileURLToPath } from "node:url";
import type { NextConfig } from "next";

const config: NextConfig = {
  agentRules: false,
  experimental: { agentUpgrade: false },
  outputFileTracingRoot: fileURLToPath(new URL(".", import.meta.url)),
};

export default config;
