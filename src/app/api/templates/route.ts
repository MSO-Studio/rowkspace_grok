import { json, withViewer } from "@/lib/api";
import { insertTemplate, loadState } from "@/lib/store";
import { asRecord, readJsonBody, readString } from "@/lib/validate";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  return withViewer(request, async (viewer) => {
    const body = asRecord(await readJsonBody(request));
    await insertTemplate(
      viewer.stage,
      readString(body.title, "テンプレート名", 80),
      readString(body.body, "本文", 2000),
    );
    return json(await loadState(viewer.stage, viewer.name), 201);
  });
}
