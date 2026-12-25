import { withViewer } from "@/lib/api";
import { exportLeads } from "@/lib/store";
import { seedIfEmpty } from "@/lib/seed";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  return withViewer(request, async (viewer) => {
    await seedIfEmpty(viewer.stage);
    const leads = await exportLeads(viewer.stage);
    return new Response(JSON.stringify({ exportedAt: new Date().toISOString(), leads }, null, 2), {
      headers: {
        "content-type": "application/json; charset=utf-8",
        "content-disposition": 'attachment; filename="mso-x-leads.json"',
        "cache-control": "private, no-store",
      },
    });
  });
}
