import type { NextConfig } from "next";

const isGithubPages = process.env.GITHUB_PAGES === "true";
const rawBasePath = process.env.NEXT_PUBLIC_BASE_PATH || (isGithubPages ? "/nu-troi" : "");

const nextConfig: NextConfig = {
  ...(isGithubPages
    ? {
        output: "export",
        basePath: rawBasePath,
        trailingSlash: true,
      }
    : {}),
  experimental: {
    optimizePackageImports: ["lucide-react"],
  },
  images: {
    unoptimized: true,
  },
};

export default nextConfig;
