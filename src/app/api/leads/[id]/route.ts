import { json, jsonError, withViewer } from "@/lib/api";
import { deleteLead, loadState, updateLead } from "@/lib/store";
import {
  asRecord,
  readCategory,
  readDate,
  readHandle,
  readJsonBody,
  readStatus,
  readString,
  readTags,
  readXUrl,
} from "@/lib/validate";

export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, context: RouteContext) {
  return withViewer(request, async (viewer) => {
    const { id } = await context.params;
    const body = asRecord(await readJsonBody(request));
    const patch: Parameters<typeof updateLead>[2] = {};
    if ("authorHandle" in body) patch.authorHandle = readHandle(body.authorHandle);
    if ("xUrl" in body) patch.xUrl = readXUrl(body.xUrl);
    if ("category" in body) patch.category = readCategory(body.category);
    if ("summary" in body) patch.summary = readString(body.summary, "要約", 500);
    if ("actionMemo" in body) patch.actionMemo = readString(body.actionMemo ?? "", "対応メモ", 500, false);
    if ("tags" in body) patch.tags = readTags(body.tags);
    if ("date" in body) patch.date = readDate(body.date);
    if ("status" in body) patch.status = readStatus(body.status);
    const updated = await updateLead(viewer.stage, id, patch);
    if (!updated) return jsonError("対象のポストが見つかりません。", 404);
    return json(await loadState(viewer.stage, viewer.name));
  });
}

export async function DELETE(request: Request, context: RouteContext) {
  return withViewer(request, async (viewer) => {
    const { id } = await context.params;
    const deleted = await deleteLead(viewer.stage, id);
    if (!deleted) return jsonError("対象のポストが見つかりません。", 404);
    return json(await loadState(viewer.stage, viewer.name));
  });
}
