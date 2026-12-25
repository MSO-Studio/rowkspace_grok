import { json, withViewer } from "@/lib/api";
import { insertSearch, loadState } from "@/lib/store";
import { asRecord, readJsonBody, readString } from "@/lib/validate";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  return withViewer(request, async (viewer) => {
    const body = asRecord(await readJsonBody(request));
    await insertSearch(
      viewer.stage,
      readString(body.title, "検索名", 80),
      readString(body.query, "検索クエリ", 500),
    );
    return json(await loadState(viewer.stage, viewer.name), 201);
  });
}
