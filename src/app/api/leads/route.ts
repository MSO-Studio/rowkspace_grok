import { json, withViewer } from "@/lib/api";
import { jstToday } from "@/lib/jst";
import { insertLead, loadState } from "@/lib/store";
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

export async function POST(request: Request) {
  return withViewer(request, async (viewer) => {
    const body = asRecord(await readJsonBody(request));
    await insertLead(viewer.stage, {
      authorHandle: readHandle(body.authorHandle),
      xUrl: readXUrl(body.xUrl),
      category: readCategory(body.category),
      summary: readString(body.summary, "要約", 500),
      actionMemo: readString(body.actionMemo ?? "", "対応メモ", 500, false),
      tags: readTags(body.tags),
      date: body.date ? readDate(body.date) : jstToday(),
      status: body.status ? readStatus(body.status) : "未対応",
    });
    return json(await loadState(viewer.stage, viewer.name), 201);
  });
}
