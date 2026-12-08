import type { NextConfig } from "next";

/** A short "what's new" line for the update pop-up: the title of the merged pull
 *  request (GitHub merge commits put it on the line after "Merge pull request …").
 *  Plain commits give no note, and the pop-up shows a general message instead. */
function buildNote(message: string): string {
  const lines = message.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (/^Merge pull request #\d+/.test(lines[0] ?? "") && lines[1]) return lines[1].slice(0, 140);
  return "";
}

const nextConfig: NextConfig = {
  eslint: { ignoreDuringBuilds: true },
  // A new id for every deploy: the update pop-up compares the version a page was
  // loaded with against the version that is live now (see /api/version).
  env: {
    NEXT_PUBLIC_BUILD_ID: process.env.VERCEL_GIT_COMMIT_SHA || process.env.VERCEL_DEPLOYMENT_ID || String(Date.now()),
    NEXT_PUBLIC_BUILD_NOTE: buildNote(process.env.VERCEL_GIT_COMMIT_MESSAGE ?? ""),
  },
  headers: async () => [
    {
      source: "/sw.js",
      headers: [
        { key: "Cache-Control", value: "public, max-age=0, must-revalidate" },
        { key: "Service-Worker-Allowed", value: "/" },
      ],
    },
  ],
};

export default nextConfig;
