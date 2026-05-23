import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  /** Keeps @google/adk out of the server bundle; avoids express "Critical dependency" warnings and speeds cold compiles. */
  serverExternalPackages: ["@google/adk"],
};

export default nextConfig;
