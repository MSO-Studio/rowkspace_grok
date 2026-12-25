import { newId, sql } from "./db";
import { addDays, jstToday, recentJstDates } from "./jst";
import { seedIfEmpty } from "./seed";
import type {
  AppStage,
  AppState,
  ChecklistItem,
  DayHistory,
  Lead,
} from "./types";
import { parseTagsJson } from "./validate";

type LeadRow = {
  id: string;
  author_handle: string;
  x_url: string;
  category: Lead["category"];
  summary: string;
  action_memo: string;
  tags: string;
  lead_date: string;
  status: Lead["status"];
};

type TemplateRow = { id: string; title: string; body: string; sort_order: number };
type SearchRow = { id: string; title: string; query: string; sort_order: number };
type ItemRow = { id: string; title: string; sort_order: number };
type CompletionRow = { item_id: string; date_jst: string; completed: boolean };

function mapLead(row: LeadRow): Lead {
  return {
    id: row.id,
    authorHandle: row.author_handle,
    xUrl: row.x_url,
    category: row.category,
    summary: row.summary,
    actionMemo: row.action_memo,
    tags: parseTagsJson(row.tags),
    date: row.lead_date,
    status: row.status,
  };
}

export async function loadState(stage: AppStage, viewerName: string): Promise<AppState> {
  await seedIfEmpty(stage);
  const today = jstToday();
  const historyDates = recentJstDates(7, today);
  const [leads, templates, searches, items, completions] = await Promise.all([
    sql<LeadRow>(
      `select id, author_handle, x_url, category, summary, action_memo, tags, lead_date, status
       from leads where stage = $1
       order by lead_date desc, updated_at desc`,
      [stage],
    ),
    sql<TemplateRow>(
      `select id, title, body, sort_order from templates where stage = $1 order by sort_order, created_at`,
      [stage],
    ),
    sql<SearchRow>(
      `select id, title, query, sort_order from search_shortcuts where stage = $1 order by sort_order, created_at`,
      [stage],
    ),
    sql<ItemRow>(
      `select id, title, sort_order from checklist_items where stage = $1 order by sort_order, created_at`,
      [stage],
    ),
    sql<CompletionRow>(
      `select item_id, date_jst, completed from checklist_completions
       where stage = $1 and date_jst >= $2 and date_jst <= $3`,
      [stage, addDays(today, -60), today],
    ),
  ]);

  const mappedItems: ChecklistItem[] = items.map((item) => ({
    id: item.id,
    title: item.title,
    sortOrder: item.sort_order,
  }));
  const completedToday = completions
    .filter((row) => row.date_jst === today && row.completed)
    .map((row) => row.item_id)
    .filter((id) => mappedItems.some((item) => item.id === id));

  return {
    viewerName,
    today,
    leads: leads.map(mapLead),
    templates: templates.map((row) => ({
      id: row.id,
      title: row.title,
      body: row.body,
      sortOrder: row.sort_order,
    })),
    searches: searches.map((row) => ({
      id: row.id,
      title: row.title,
      query: row.query,
      sortOrder: row.sort_order,
    })),
    checklist: {
      items: mappedItems,
      completedIds: completedToday,
      history: buildHistory(historyDates, mappedItems, completions),
      streak: computeStreak(today, mappedItems, completions),
    },
  };
}

function buildHistory(dates: string[], items: ChecklistItem[], completions: CompletionRow[]): DayHistory[] {
  return dates.map((date) => {
    const done = new Set(
      completions.filter((row) => row.date_jst === date && row.completed).map((row) => row.item_id),
    );
    return {
      date,
      completed: items.filter((item) => done.has(item.id)).length,
      total: items.length,
    };
  });
}

function dayComplete(date: string, items: ChecklistItem[], completions: CompletionRow[]): boolean {
  if (items.length === 0) return false;
  const done = new Set(
    completions.filter((row) => row.date_jst === date && row.completed).map((row) => row.item_id),
  );
  return items.every((item) => done.has(item.id));
}

function computeStreak(today: string, items: ChecklistItem[], completions: CompletionRow[]): number {
  let cursor = dayComplete(today, items, completions) ? today : addDays(today, -1);
  let streak = 0;
  while (dayComplete(cursor, items, completions)) {
    streak += 1;
    cursor = addDays(cursor, -1);
    if (streak > 365) break;
  }
  return streak;
}

export async function insertLead(stage: AppStage, lead: Omit<Lead, "id">): Promise<void> {
  await sql(
    `insert into leads (id, stage, author_handle, x_url, category, summary, action_memo, tags, lead_date, status)
     values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
    [
      newId(),
      stage,
      lead.authorHandle,
      lead.xUrl,
      lead.category,
      lead.summary,
      lead.actionMemo,
      JSON.stringify(lead.tags),
      lead.date,
      lead.status,
    ],
  );
}

export async function updateLead(
  stage: AppStage,
  id: string,
  lead: Partial<Omit<Lead, "id">>,
): Promise<boolean> {
  const current = await sql<LeadRow>(
    `select id, author_handle, x_url, category, summary, action_memo, tags, lead_date, status
     from leads where stage = $1 and id = $2`,
    [stage, id],
  );
  const row = current[0];
  if (!row) return false;
  const next = { ...mapLead(row), ...lead };
  await sql(
    `update leads set author_handle = $3, x_url = $4, category = $5, summary = $6, action_memo = $7,
      tags = $8, lead_date = $9, status = $10, updated_at = now()
     where stage = $1 and id = $2`,
    [
      stage,
      id,
      next.authorHandle,
      next.xUrl,
      next.category,
      next.summary,
      next.actionMemo,
      JSON.stringify(next.tags),
      next.date,
      next.status,
    ],
  );
  return true;
}

export async function deleteLead(stage: AppStage, id: string): Promise<boolean> {
  const rows = await sql<{ id: string }>(`delete from leads where stage = $1 and id = $2 returning id`, [stage, id]);
  return rows.length > 0;
}

export async function existingLeadUrls(stage: AppStage): Promise<Set<string>> {
  const rows = await sql<{ x_url: string }>(`select x_url from leads where stage = $1`, [stage]);
  return new Set(rows.map((row) => row.x_url));
}

export async function insertTemplate(stage: AppStage, title: string, body: string): Promise<void> {
  const max = await sql<{ max: number | null }>(`select max(sort_order) as max from templates where stage = $1`, [stage]);
  await sql(`insert into templates (id, stage, title, body, sort_order) values ($1, $2, $3, $4, $5)`, [
    newId(),
    stage,
    title,
    body,
    (max[0]?.max ?? -1) + 1,
  ]);
}

export async function updateTemplate(stage: AppStage, id: string, title: string, body: string): Promise<boolean> {
  const rows = await sql<{ id: string }>(
    `update templates set title = $3, body = $4, updated_at = now() where stage = $1 and id = $2 returning id`,
    [stage, id, title, body],
  );
  return rows.length > 0;
}

export async function deleteTemplate(stage: AppStage, id: string): Promise<boolean> {
  const rows = await sql<{ id: string }>(`delete from templates where stage = $1 and id = $2 returning id`, [stage, id]);
  return rows.length > 0;
}

export async function insertSearch(stage: AppStage, title: string, query: string): Promise<void> {
  const max = await sql<{ max: number | null }>(
    `select max(sort_order) as max from search_shortcuts where stage = $1`,
    [stage],
  );
  await sql(`insert into search_shortcuts (id, stage, title, query, sort_order) values ($1, $2, $3, $4, $5)`, [
    newId(),
    stage,
    title,
    query,
    (max[0]?.max ?? -1) + 1,
  ]);
}

export async function updateSearch(stage: AppStage, id: string, title: string, query: string): Promise<boolean> {
  const rows = await sql<{ id: string }>(
    `update search_shortcuts set title = $3, query = $4, updated_at = now() where stage = $1 and id = $2 returning id`,
    [stage, id, title, query],
  );
  return rows.length > 0;
}

export async function deleteSearch(stage: AppStage, id: string): Promise<boolean> {
  const rows = await sql<{ id: string }>(
    `delete from search_shortcuts where stage = $1 and id = $2 returning id`,
    [stage, id],
  );
  return rows.length > 0;
}

export async function insertChecklistItem(stage: AppStage, title: string): Promise<void> {
  const max = await sql<{ max: number | null }>(
    `select max(sort_order) as max from checklist_items where stage = $1`,
    [stage],
  );
  await sql(`insert into checklist_items (id, stage, title, sort_order) values ($1, $2, $3, $4)`, [
    newId(),
    stage,
    title,
    (max[0]?.max ?? -1) + 1,
  ]);
}

export async function updateChecklistItem(stage: AppStage, id: string, title: string): Promise<boolean> {
  const rows = await sql<{ id: string }>(
    `update checklist_items set title = $3, updated_at = now() where stage = $1 and id = $2 returning id`,
    [stage, id, title],
  );
  return rows.length > 0;
}

export async function deleteChecklistItem(stage: AppStage, id: string): Promise<boolean> {
  const rows = await sql<{ id: string }>(
    `delete from checklist_items where stage = $1 and id = $2 returning id`,
    [stage, id],
  );
  if (rows.length === 0) return false;
  await sql(`delete from checklist_completions where stage = $1 and item_id = $2`, [stage, id]);
  return true;
}

export async function setChecklistCompletion(
  stage: AppStage,
  itemId: string,
  date: string,
  completed: boolean,
): Promise<boolean> {
  const items = await sql<{ id: string }>(`select id from checklist_items where stage = $1 and id = $2`, [stage, itemId]);
  if (items.length === 0) return false;
  await sql(
    `insert into checklist_completions (stage, item_id, date_jst, completed, updated_at)
     values ($1, $2, $3, $4, now())
     on conflict (stage, item_id, date_jst)
     do update set completed = excluded.completed, updated_at = now()`,
    [stage, itemId, date, completed],
  );
  return true;
}

export async function exportLeads(stage: AppStage): Promise<Lead[]> {
  const rows = await sql<LeadRow>(
    `select id, author_handle, x_url, category, summary, action_memo, tags, lead_date, status
     from leads where stage = $1 order by lead_date desc, updated_at desc`,
    [stage],
  );
  return rows.map(mapLead);
}
