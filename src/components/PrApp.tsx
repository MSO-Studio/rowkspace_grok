"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { fetchState, sendJson } from "@/lib/client";
import { formatJstLabel } from "@/lib/jst";
import {
  HASHTAG_GROUPS,
  LEAD_CATEGORIES,
  LEAD_STATUSES,
  type AppState,
  type Lead,
  type LeadCategory,
  type LeadStatus,
  type SearchShortcut,
  type Template,
} from "@/lib/types";
import { graphemeLength, hasHashtag, toggleHashtag, xIntentUrl, xSearchUrl, xWeightedLength } from "@/lib/x-text";

type TabId = "leads" | "compose" | "search" | "routine";

const TABS: { id: TabId; label: string; short: string }[] = [
  { id: "leads", label: "今日のX巡回ボード", short: "巡回" },
  { id: "compose", label: "投稿テンプレート", short: "投稿" },
  { id: "search", label: "X検索ショートカット", short: "検索" },
  { id: "routine", label: "毎日の広報ルーティン", short: "日課" },
];

const emptyLeadForm = {
  authorHandle: "",
  xUrl: "",
  category: "依頼・困りごと" as LeadCategory,
  summary: "",
  actionMemo: "",
  tags: "",
  date: "",
  status: "未対応" as LeadStatus,
};

export function PrApp() {
  const [tab, setTab] = useState<TabId>("leads");
  const [state, setState] = useState<AppState | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [theme, setTheme] = useState<"dark" | "light">("dark");

  const load = useCallback(async () => {
    try {
      setError("");
      setState(await fetchState());
    } catch (err) {
      setError(err instanceof Error ? err.message : "読み込みに失敗しました。");
    }
  }, []);

  useEffect(() => {
    const saved = window.localStorage.getItem("mso-theme");
    if (saved === "light" || saved === "dark") setTheme(saved);
    void load();
  }, [load]);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    window.localStorage.setItem("mso-theme", theme);
  }, [theme]);

  const run = useCallback(
    async (action: () => Promise<AppState | void>, success?: string) => {
      setBusy(true);
      setError("");
      try {
        const next = await action();
        if (next) setState(next);
        if (success) {
          setNotice(success);
          window.setTimeout(() => setNotice(""), 2400);
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : "処理に失敗しました。");
      } finally {
        setBusy(false);
      }
    },
    [],
  );

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <Brand today={state?.today} viewerName={state?.viewerName} />
        <nav className="side-nav" aria-label="メインメニュー">
          {TABS.map((item) => (
            <button
              key={item.id}
              type="button"
              className={tab === item.id ? "nav-btn active" : "nav-btn"}
              onClick={() => setTab(item.id)}
            >
              {item.label}
            </button>
          ))}
        </nav>
        <button type="button" className="ghost-btn" onClick={() => setTheme(theme === "dark" ? "light" : "dark")}>
          {theme === "dark" ? "ライト表示" : "ダーク表示"}
        </button>
      </aside>

      <div className="main-column">
        <header className="topbar">
          <Brand today={state?.today} viewerName={state?.viewerName} compact />
          <button type="button" className="ghost-btn" onClick={() => setTheme(theme === "dark" ? "light" : "dark")}>
            {theme === "dark" ? "ライト" : "ダーク"}
          </button>
        </header>

        {error ? <p className="banner error">{error}</p> : null}
        {notice ? <p className="banner ok">{notice}</p> : null}
        {busy ? <p className="banner">保存しています…</p> : null}

        {!state ? (
          <p className="empty">読み込み中です…</p>
        ) : (
          <>
            {tab === "leads" ? <LeadBoard state={state} run={run} /> : null}
            {tab === "compose" ? <Composer state={state} run={run} /> : null}
            {tab === "search" ? <SearchBoard state={state} run={run} /> : null}
            {tab === "routine" ? <RoutineBoard state={state} run={run} /> : null}
          </>
        )}
      </div>

      <nav className="bottom-nav" aria-label="メインメニュー">
        {TABS.map((item) => (
          <button
            key={item.id}
            type="button"
            className={tab === item.id ? "bottom-btn active" : "bottom-btn"}
            onClick={() => setTab(item.id)}
          >
            {item.short}
          </button>
        ))}
      </nav>
    </div>
  );
}

function Brand({
  today,
  viewerName,
  compact = false,
}: {
  today?: string;
  viewerName?: string;
  compact?: boolean;
}) {
  return (
    <div className={compact ? "brand compact" : "brand"}>
      <p className="eyebrow">MSO Studio</p>
      <h1>X広報ルーティン</h1>
      <p className="muted">
        {today ? `${formatJstLabel(today)} ／ ` : ""}
        {viewerName ? `${viewerName} で同期中` : "PCとスマホで同じデータを使えます"}
      </p>
    </div>
  );
}

function LeadBoard({
  state,
  run,
}: {
  state: AppState;
  run: (action: () => Promise<AppState | void>, success?: string) => Promise<void>;
}) {
  const [category, setCategory] = useState<"すべて" | LeadCategory>("すべて");
  const [status, setStatus] = useState<"すべて" | LeadStatus>("すべて");
  const [showForm, setShowForm] = useState(false);
  const [showIo, setShowIo] = useState(false);
  const [editing, setEditing] = useState<Lead | null>(null);
  const [form, setForm] = useState({ ...emptyLeadForm, date: state.today });
  const [importText, setImportText] = useState("");

  const filtered = useMemo(
    () =>
      state.leads.filter(
        (lead) => (category === "すべて" || lead.category === category) && (status === "すべて" || lead.status === status),
      ),
    [state.leads, category, status],
  );

  function openCreate() {
    setEditing(null);
    setForm({ ...emptyLeadForm, date: state.today });
    setShowForm(true);
  }

  function openEdit(lead: Lead) {
    setEditing(lead);
    setForm({
      authorHandle: lead.authorHandle,
      xUrl: lead.xUrl,
      category: lead.category,
      summary: lead.summary,
      actionMemo: lead.actionMemo,
      tags: lead.tags.join(" "),
      date: lead.date,
      status: lead.status,
    });
    setShowForm(true);
  }

  return (
    <section className="panel">
      <div className="panel-head">
        <div>
          <h2>今日のX巡回ボード</h2>
          <p className="muted">見つけたポストを残し、対応状況をその場で更新します。</p>
        </div>
        <div className="row-actions">
          <button type="button" className="primary-btn" onClick={openCreate}>
            追加
          </button>
          <button type="button" className="ghost-btn" onClick={() => setShowIo(true)}>
            JSON入出力
          </button>
        </div>
      </div>

      <div className="filters">
        <FilterRow
          label="カテゴリ"
          value={category}
          options={["すべて", ...LEAD_CATEGORIES]}
          onChange={(value) => setCategory(value as "すべて" | LeadCategory)}
        />
        <FilterRow
          label="ステータス"
          value={status}
          options={["すべて", ...LEAD_STATUSES]}
          onChange={(value) => setStatus(value as "すべて" | LeadStatus)}
        />
      </div>

      {filtered.length === 0 ? (
        <p className="empty">条件に合うポストはまだありません。</p>
      ) : (
        <div className="card-list">
          {filtered.map((lead) => (
            <article key={lead.id} className="card">
              <div className="card-top">
                <strong>{lead.authorHandle}</strong>
                <span className={`pill status-${lead.status}`}>{lead.status}</span>
              </div>
              <p className="meta">
                {lead.category} ／ {lead.date}
              </p>
              <p>{lead.summary}</p>
              {lead.actionMemo ? <p className="memo">メモ: {lead.actionMemo}</p> : null}
              {lead.tags.length > 0 ? (
                <div className="chip-row">
                  {lead.tags.map((tag) => (
                    <span key={tag} className="chip static">
                      {tag}
                    </span>
                  ))}
                </div>
              ) : null}
              <div className="status-row">
                {LEAD_STATUSES.map((item) => (
                  <button
                    key={item}
                    type="button"
                    className={lead.status === item ? "status-btn active" : "status-btn"}
                    onClick={() =>
                      run(() => sendJson(`/api/leads/${lead.id}`, "PATCH", { status: item }), `${item}に更新しました`)
                    }
                  >
                    {item}
                  </button>
                ))}
              </div>
              <div className="row-actions">
                <a className="primary-btn" href={lead.xUrl} target="_blank" rel="noopener noreferrer">
                  Xで開く
                </a>
                <button type="button" className="ghost-btn" onClick={() => openEdit(lead)}>
                  編集
                </button>
                <button
                  type="button"
                  className="danger-btn"
                  onClick={() => {
                    if (window.confirm("このポストをボードから削除しますか？")) {
                      void run(() => sendJson(`/api/leads/${lead.id}`, "DELETE"), "削除しました");
                    }
                  }}
                >
                  削除
                </button>
              </div>
            </article>
          ))}
        </div>
      )}

      {showForm ? (
        <Modal title={editing ? "ポストを編集" : "ポストを追加"} onClose={() => setShowForm(false)}>
          <form
            className="stack"
            onSubmit={(event) => {
              event.preventDefault();
              const payload = { ...form, tags: form.tags };
              void run(
                () =>
                  editing
                    ? sendJson(`/api/leads/${editing.id}`, "PATCH", payload)
                    : sendJson("/api/leads", "POST", payload),
                editing ? "更新しました" : "追加しました",
              ).then(() => setShowForm(false));
            }}
          >
            <Field label="アカウント名">
              <input value={form.authorHandle} onChange={(e) => setForm({ ...form, authorHandle: e.target.value })} required />
            </Field>
            <Field label="XのURL">
              <input value={form.xUrl} onChange={(e) => setForm({ ...form, xUrl: e.target.value })} required />
            </Field>
            <Field label="カテゴリ">
              <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value as LeadCategory })}>
                {LEAD_CATEGORIES.map((item) => (
                  <option key={item}>{item}</option>
                ))}
              </select>
            </Field>
            <Field label="要約">
              <textarea value={form.summary} onChange={(e) => setForm({ ...form, summary: e.target.value })} required rows={3} />
            </Field>
            <Field label="対応メモ">
              <textarea value={form.actionMemo} onChange={(e) => setForm({ ...form, actionMemo: e.target.value })} rows={3} />
            </Field>
            <Field label="タグ（空白区切り）">
              <input value={form.tags} onChange={(e) => setForm({ ...form, tags: e.target.value })} />
            </Field>
            <Field label="日付">
              <input type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} required />
            </Field>
            <Field label="ステータス">
              <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as LeadStatus })}>
                {LEAD_STATUSES.map((item) => (
                  <option key={item}>{item}</option>
                ))}
              </select>
            </Field>
            <button type="submit" className="primary-btn">
              保存
            </button>
          </form>
        </Modal>
      ) : null}

      {showIo ? (
        <Modal title="JSONインポート / エクスポート" onClose={() => setShowIo(false)}>
          <div className="stack">
            <p className="muted">調査バッチをJSONで取り込み、同じURLは飛ばします。書き出したファイルは控えにも使えます。</p>
            <button
              type="button"
              className="primary-btn"
              onClick={() =>
                run(async () => {
                  const response = await fetch("/api/leads/export", { cache: "no-store" });
                  if (!response.ok) throw new Error("書き出しに失敗しました。");
                  const blob = await response.blob();
                  const url = URL.createObjectURL(blob);
                  const link = document.createElement("a");
                  link.href = url;
                  link.download = "mso-x-leads.json";
                  link.click();
                  URL.revokeObjectURL(url);
                }, "JSONを書き出しました")
              }
            >
              JSONを書き出す
            </button>
            <Field label="取り込むJSON">
              <textarea value={importText} onChange={(e) => setImportText(e.target.value)} rows={10} />
            </Field>
            <label className="file-btn">
              ファイルを選ぶ
              <input
                type="file"
                accept="application/json,.json"
                onChange={async (event) => {
                  const file = event.target.files?.[0];
                  if (!file) return;
                  setImportText(await file.text());
                }}
              />
            </label>
            <button
              type="button"
              className="primary-btn"
              onClick={() =>
                run(async () => {
                  let parsed: unknown;
                  try {
                    parsed = JSON.parse(importText) as unknown;
                  } catch {
                    throw new Error("JSONの形式が正しくありません。");
                  }
                  const next = await sendJson<AppState & { importResult?: { imported: number; skipped: number } }>(
                    "/api/leads/import",
                    "POST",
                    parsed,
                  );
                  setShowIo(false);
                  return next;
                }, "インポートしました")
              }
            >
              インポート
            </button>
          </div>
        </Modal>
      ) : null}
    </section>
  );
}

function Composer({
  state,
  run,
}: {
  state: AppState;
  run: (action: () => Promise<AppState | void>, success?: string) => Promise<void>;
}) {
  const [selectedId, setSelectedId] = useState(state.templates[0]?.id ?? "");
  const selected = state.templates.find((item) => item.id === selectedId) ?? state.templates[0];
  const [draft, setDraft] = useState(selected?.body ?? "");
  const [editing, setEditing] = useState<Template | null>(null);
  const [form, setForm] = useState({ title: "", body: "" });
  const [showForm, setShowForm] = useState(false);

  useEffect(() => {
    if (!selectedId && state.templates[0]) {
      setSelectedId(state.templates[0].id);
      setDraft(state.templates[0].body);
    }
  }, [selectedId, state.templates]);

  const jpCount = graphemeLength(draft);
  const weighted = xWeightedLength(draft);
  const over = weighted > 280 || jpCount > 140;

  function choose(template: Template) {
    setSelectedId(template.id);
    setDraft(template.body);
  }

  return (
    <section className="panel">
      <div className="panel-head">
        <div>
          <h2>投稿テンプレート＆ハッシュタグ</h2>
          <p className="muted">文面を整えてコピーし、Xの投稿画面で最終確認してから手動投稿します。</p>
        </div>
        <button
          type="button"
          className="primary-btn"
          onClick={() => {
            setEditing(null);
            setForm({ title: "", body: "" });
            setShowForm(true);
          }}
        >
          テンプレ追加
        </button>
      </div>

      <div className="template-list">
        {state.templates.map((template) => (
          <button
            key={template.id}
            type="button"
            className={selected?.id === template.id ? "template-btn active" : "template-btn"}
            onClick={() => choose(template)}
          >
            {template.title}
          </button>
        ))}
      </div>

      {selected ? (
        <div className="row-actions">
          <button
            type="button"
            className="ghost-btn"
            onClick={() => {
              setEditing(selected);
              setForm({ title: selected.title, body: selected.body });
              setShowForm(true);
            }}
          >
            このテンプレを編集
          </button>
          <button
            type="button"
            className="danger-btn"
            onClick={() => {
              if (window.confirm("このテンプレートを削除しますか？")) {
                void run(() => sendJson(`/api/templates/${selected.id}`, "DELETE"), "削除しました");
              }
            }}
          >
            削除
          </button>
        </div>
      ) : (
        <p className="empty">テンプレートがありません。追加してください。</p>
      )}

      <label className="field">
        <span>投稿文</span>
        <textarea value={draft} onChange={(e) => setDraft(e.target.value)} rows={10} />
      </label>

      <div className={over ? "counter over" : "counter"}>
        <span>日本語 {jpCount} / 140</span>
        <span>X換算 {weighted} / 280</span>
      </div>

      {HASHTAG_GROUPS.map((group) => (
        <div key={group.label} className="stack tight">
          <p className="muted">{group.label}</p>
          <div className="chip-row">
            {group.tags.map((tag) => (
              <button
                key={tag}
                type="button"
                className={hasHashtag(draft, tag) ? "chip active" : "chip"}
                onClick={() => setDraft(toggleHashtag(draft, tag))}
              >
                {tag}
              </button>
            ))}
          </div>
        </div>
      ))}

      <div className="row-actions">
        <button
          type="button"
          className="primary-btn"
          onClick={async () => {
            await navigator.clipboard.writeText(draft);
          }}
        >
          コピー
        </button>
        <a className="primary-btn" href={xIntentUrl(draft)} target="_blank" rel="noopener noreferrer">
          Xで投稿画面を開く
        </a>
      </div>

      {showForm ? (
        <Modal title={editing ? "テンプレートを編集" : "テンプレートを追加"} onClose={() => setShowForm(false)}>
          <form
            className="stack"
            onSubmit={(event) => {
              event.preventDefault();
              void run(
                () =>
                  editing
                    ? sendJson(`/api/templates/${editing.id}`, "PATCH", form)
                    : sendJson("/api/templates", "POST", form),
                "保存しました",
              ).then(() => setShowForm(false));
            }}
          >
            <Field label="テンプレート名">
              <input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required />
            </Field>
            <Field label="本文">
              <textarea value={form.body} onChange={(e) => setForm({ ...form, body: e.target.value })} required rows={8} />
            </Field>
            <button type="submit" className="primary-btn">
              保存
            </button>
          </form>
        </Modal>
      ) : null}
    </section>
  );
}

function SearchBoard({
  state,
  run,
}: {
  state: AppState;
  run: (action: () => Promise<AppState | void>, success?: string) => Promise<void>;
}) {
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<SearchShortcut | null>(null);
  const [form, setForm] = useState({ title: "", query: "" });

  return (
    <section className="panel">
      <div className="panel-head">
        <div>
          <h2>スパム除外済み X検索</h2>
          <p className="muted">販売告知やアフィリエイト寄りの投稿を外した検索を、最新順で開きます。</p>
        </div>
        <button
          type="button"
          className="primary-btn"
          onClick={() => {
            setEditing(null);
            setForm({ title: "", query: "" });
            setShowForm(true);
          }}
        >
          検索を追加
        </button>
      </div>

      <div className="card-list">
        {state.searches.map((item) => (
          <article key={item.id} className="card">
            <h3>{item.title}</h3>
            <p className="query">{item.query}</p>
            <div className="row-actions">
              <a className="primary-btn" href={xSearchUrl(item.query)} target="_blank" rel="noopener noreferrer">
                最新ポストを開く
              </a>
              <button
                type="button"
                className="ghost-btn"
                onClick={() => {
                  setEditing(item);
                  setForm({ title: item.title, query: item.query });
                  setShowForm(true);
                }}
              >
                編集
              </button>
              <button
                type="button"
                className="danger-btn"
                onClick={() => {
                  if (window.confirm("この検索ショートカットを削除しますか？")) {
                    void run(() => sendJson(`/api/searches/${item.id}`, "DELETE"), "削除しました");
                  }
                }}
              >
                削除
              </button>
            </div>
          </article>
        ))}
      </div>

      {showForm ? (
        <Modal title={editing ? "検索を編集" : "検索を追加"} onClose={() => setShowForm(false)}>
          <form
            className="stack"
            onSubmit={(event) => {
              event.preventDefault();
              void run(
                () =>
                  editing
                    ? sendJson(`/api/searches/${editing.id}`, "PATCH", form)
                    : sendJson("/api/searches", "POST", form),
                "保存しました",
              ).then(() => setShowForm(false));
            }}
          >
            <Field label="検索名">
              <input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required />
            </Field>
            <Field label="検索クエリ">
              <textarea value={form.query} onChange={(e) => setForm({ ...form, query: e.target.value })} required rows={4} />
            </Field>
            <button type="submit" className="primary-btn">
              保存
            </button>
          </form>
        </Modal>
      ) : null}
    </section>
  );
}

function RoutineBoard({
  state,
  run,
}: {
  state: AppState;
  run: (action: () => Promise<AppState | void>, success?: string) => Promise<void>;
}) {
  const total = state.checklist.items.length;
  const done = state.checklist.completedIds.length;
  const percent = total === 0 ? 0 : Math.round((done / total) * 100);
  const [newTitle, setNewTitle] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState("");

  return (
    <section className="panel">
      <div className="panel-head">
        <div>
          <h2>毎日の広報ルーティン</h2>
          <p className="muted">日本時間の日付ごとに記録します。連続達成日数もここに残ります。</p>
        </div>
        <div className="streak">
          <strong>{state.checklist.streak}</strong>
          <span>日連続</span>
        </div>
      </div>

      <div className="progress-wrap">
        <div className="progress-label">
          今日の進捗 {done} / {total}
        </div>
        <div className="progress-bar" aria-hidden="true">
          <span style={{ width: `${percent}%` }} />
        </div>
      </div>

      <div className="stack">
        {state.checklist.items.map((item) => {
          const checked = state.checklist.completedIds.includes(item.id);
          return (
            <div key={item.id} className={checked ? "check-item done" : "check-item"}>
              <label>
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() =>
                    run(() => sendJson("/api/checklist/toggle", "POST", { itemId: item.id, completed: !checked }))
                  }
                />
                {editingId === item.id ? (
                  <input value={editingTitle} onChange={(e) => setEditingTitle(e.target.value)} />
                ) : (
                  <span>{item.title}</span>
                )}
              </label>
              <div className="row-actions">
                {editingId === item.id ? (
                  <button
                    type="button"
                    className="ghost-btn"
                    onClick={() =>
                      run(() => sendJson(`/api/checklist/items/${item.id}`, "PATCH", { title: editingTitle }), "更新しました").then(
                        () => setEditingId(null),
                      )
                    }
                  >
                    保存
                  </button>
                ) : (
                  <button
                    type="button"
                    className="ghost-btn"
                    onClick={() => {
                      setEditingId(item.id);
                      setEditingTitle(item.title);
                    }}
                  >
                    編集
                  </button>
                )}
                <button
                  type="button"
                  className="danger-btn"
                  onClick={() => {
                    if (window.confirm("この項目を削除しますか？")) {
                      void run(() => sendJson(`/api/checklist/items/${item.id}`, "DELETE"), "削除しました");
                    }
                  }}
                >
                  削除
                </button>
              </div>
            </div>
          );
        })}
      </div>

      <form
        className="inline-form"
        onSubmit={(event) => {
          event.preventDefault();
          void run(() => sendJson("/api/checklist/items", "POST", { title: newTitle }), "項目を追加しました").then(() =>
            setNewTitle(""),
          );
        }}
      >
        <input value={newTitle} onChange={(e) => setNewTitle(e.target.value)} placeholder="新しい日課を追加" required />
        <button type="submit" className="primary-btn">
          追加
        </button>
      </form>

      <h3>直近7日の履歴</h3>
      <div className="history-grid">
        {state.checklist.history.map((day) => (
          <div key={day.date} className="history-card">
            <strong>{formatJstLabel(day.date)}</strong>
            <span>
              {day.completed} / {day.total}
            </span>
          </div>
        ))}
      </div>
    </section>
  );
}

function FilterRow({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: readonly string[];
  onChange: (value: string) => void;
}) {
  return (
    <div className="filter-block">
      <p className="muted">{label}</p>
      <div className="chip-row">
        {options.map((option) => (
          <button
            key={option}
            type="button"
            className={value === option ? "chip active" : "chip"}
            onClick={() => onChange(option)}
          >
            {option}
          </button>
        ))}
      </div>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
    </label>
  );
}

function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <div className="modal-backdrop" onClick={onClose} role="presentation">
      <div className="modal" role="dialog" aria-modal="true" aria-label={title} onClick={(event) => event.stopPropagation()}>
        <div className="panel-head">
          <h3>{title}</h3>
          <button type="button" className="ghost-btn" onClick={onClose}>
            閉じる
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
