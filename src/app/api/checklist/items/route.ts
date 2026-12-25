import { json, withViewer } from "@/lib/api";
import { insertChecklistItem, loadState } from "@/lib/store";
import { asRecord, readJsonBody, readString } from "@/lib/validate";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  return withViewer(request, async (viewer) => {
    const body = asRecord(await readJsonBody(request));
    await insertChecklistItem(viewer.stage, readString(body.title, "項目名", 80));
    return json(await loadState(viewer.stage, viewer.name), 201);
  });
}
