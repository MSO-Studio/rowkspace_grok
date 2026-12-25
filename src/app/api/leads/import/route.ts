import { json, withViewer } from "@/lib/api";
import { jstToday } from "@/lib/jst";
import { existingLeadUrls, insertLead, loadState } from "@/lib/store";
import {
  asRecord,
  InputError,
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
    const payload = await readJsonBody(request, 1_000_000);
    const list = Array.isArray(payload)
      ? payload
      : Array.isArray(asRecord(payload).leads)
        ? (asRecord(payload).leads as unknown[])
        : null;
    if (!list) throw new InputError("インポートするJSONは配列、または leads 配列を含む形式にしてください。");
    if (list.length > 200) throw new InputError("一度に取り込めるのは200件までです。");

    const existing = await existingLeadUrls(viewer.stage);
    let imported = 0;
    let skipped = 0;
    for (const item of list) {
      const body = asRecord(item);
      const xUrl = readXUrl(body.xUrl ?? body.url);
      if (existing.has(xUrl)) {
        skipped += 1;
        continue;
      }
      await insertLead(viewer.stage, {
        authorHandle: readHandle(body.authorHandle ?? body.handle),
        xUrl,
        category: readCategory(body.category),
        summary: readString(body.summary, "要約", 500),
        actionMemo: readString(body.actionMemo ?? body.memo ?? "", "対応メモ", 500, false),
        tags: readTags(body.tags),
        date: body.date ? readDate(body.date) : jstToday(),
        status: body.status ? readStatus(body.status) : "未対応",
      });
      existing.add(xUrl);
      imported += 1;
    }

    const state = await loadState(viewer.stage, viewer.name);
    return json({ ...state, importResult: { imported, skipped } });
  });
}
