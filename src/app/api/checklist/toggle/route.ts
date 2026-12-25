import { json, jsonError, withViewer } from "@/lib/api";
import { jstToday } from "@/lib/jst";
import { loadState, setChecklistCompletion } from "@/lib/store";
import { asRecord, readDate, readJsonBody, readString } from "@/lib/validate";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  return withViewer(request, async (viewer) => {
    const body = asRecord(await readJsonBody(request));
    const itemId = readString(body.itemId, "項目", 80);
    const date = body.date ? readDate(body.date) : jstToday();
    const completed = body.completed !== false;
    const updated = await setChecklistCompletion(viewer.stage, itemId, date, completed);
    if (!updated) return jsonError("対象の項目が見つかりません。", 404);
    return json(await loadState(viewer.stage, viewer.name));
  });
}
