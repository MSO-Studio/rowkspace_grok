import { json, jsonError, withViewer } from "@/lib/api";
import { deleteTemplate, loadState, updateTemplate } from "@/lib/store";
import { asRecord, readJsonBody, readString } from "@/lib/validate";

export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, context: RouteContext) {
  return withViewer(request, async (viewer) => {
    const { id } = await context.params;
    const body = asRecord(await readJsonBody(request));
    const updated = await updateTemplate(
      viewer.stage,
      id,
      readString(body.title, "テンプレート名", 80),
      readString(body.body, "本文", 2000),
    );
    if (!updated) return jsonError("対象のテンプレートが見つかりません。", 404);
    return json(await loadState(viewer.stage, viewer.name));
  });
}

export async function DELETE(request: Request, context: RouteContext) {
  return withViewer(request, async (viewer) => {
    const { id } = await context.params;
    const deleted = await deleteTemplate(viewer.stage, id);
    if (!deleted) return jsonError("対象のテンプレートが見つかりません。", 404);
    return json(await loadState(viewer.stage, viewer.name));
  });
}
