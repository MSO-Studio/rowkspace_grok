import { json, jsonError, withViewer } from "@/lib/api";
import { deleteSearch, loadState, updateSearch } from "@/lib/store";
import { asRecord, readJsonBody, readString } from "@/lib/validate";

export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, context: RouteContext) {
  return withViewer(request, async (viewer) => {
    const { id } = await context.params;
    const body = asRecord(await readJsonBody(request));
    const updated = await updateSearch(
      viewer.stage,
      id,
      readString(body.title, "検索名", 80),
      readString(body.query, "検索クエリ", 500),
    );
    if (!updated) return jsonError("対象の検索ショートカットが見つかりません。", 404);
    return json(await loadState(viewer.stage, viewer.name));
  });
}

export async function DELETE(request: Request, context: RouteContext) {
  return withViewer(request, async (viewer) => {
    const { id } = await context.params;
    const deleted = await deleteSearch(viewer.stage, id);
    if (!deleted) return jsonError("対象の検索ショートカットが見つかりません。", 404);
    return json(await loadState(viewer.stage, viewer.name));
  });
}
