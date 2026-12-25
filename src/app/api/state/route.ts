import { json, withViewer } from "@/lib/api";
import { loadState } from "@/lib/store";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  return withViewer(request, async (viewer) => {
    const state = await loadState(viewer.stage, viewer.name);
    return json(state);
  });
}
