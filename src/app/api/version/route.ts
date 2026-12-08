// The version that is live right now. Pages compare it with the version they
// were loaded with, and offer an update when they differ (UpdatePrompt).
// "note" is a short "what's new" line (the title of the merged pull request).
export const dynamic = "force-dynamic";

export function GET() {
  return Response.json(
    {
      version: process.env.NEXT_PUBLIC_BUILD_ID ?? "",
      note: process.env.NEXT_PUBLIC_BUILD_NOTE ?? "",
    },
    { headers: { "Cache-Control": "no-store, max-age=0" } }
  );
}
