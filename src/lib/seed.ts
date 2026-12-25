import { newId, sql } from "./db";
import type { AppStage } from "./types";

const SEED_LEADS = [
  {
    authorHandle: "@SpaceDoughnuts5",
    xUrl: "https://x.com/SpaceDoughnuts5",
    category: "同業・参考ポスト",
    summary:
      "「【依頼の流れ】音声編集の依頼って、何を渡せばいいの？という方へ」（#音声編集依頼 #DLsite / 1,181インプ・13いいね・7保存）",
    actionMemo: "依頼の流れを図解・箇条書きで出すと保存されやすい好例。ボイス切り出し版の依頼フロー投稿の参考に。",
    tags: ["#音声編集依頼", "#DLsite"],
    date: "2026-12-25",
  },
  {
    authorHandle: "@UtilityNook_dev",
    xUrl: "https://x.com/UtilityNook_dev",
    category: "界隈トレンド",
    summary: "#宅録声優 #ゲーム制作 #音声編集 向けに連番抜け・ファイル名不備・不要な無音チェックツールを公開",
    actionMemo:
      "納品・ファイル整理の悩みがリアルにある裏付け。MSO-Studioの台本照合・連番リネーム・フォルダ分けの強みと相性抜群。",
    tags: ["#宅録声優", "#ゲーム制作", "#音声編集"],
    date: "2026-12-25",
  },
  {
    authorHandle: "@aoirosizuku",
    xUrl: "https://x.com/aoirosizuku",
    category: "界隈トレンド",
    summary: "宅録声優・声優向けに音声編集込みの有償販売サポートについてアンケート投稿",
    actionMemo: "音声編集の外注・サポート需要を探る動きあり。",
    tags: ["#宅録声優"],
    date: "2026-12-25",
  },
  {
    authorHandle: "@le_le_le0",
    xUrl: "https://x.com/le_le_le0",
    category: "依頼・困りごと",
    summary: "音声販売にあたって音声編集を依頼したポスト",
    actionMemo: "実際に音声編集を発注している制作者層の動き。",
    tags: ["#音声編集"],
    date: "2026-12-25",
  },
  {
    authorHandle: "@MSOStudio",
    xUrl: "https://x.com/MSOStudio/status/2131705609359929548",
    category: "同業・参考ポスト",
    summary: "自身の固定ポスト（ホームページ公開＋ボイス切り出し・ファイリング受付開始 / 250インプ・12いいね）",
    actionMemo: "今後は #宅録声優 #同人声優 #ネット声優 #音声編集依頼 向けの個別紹介ポストも追加したい。",
    tags: ["#宅録声優", "#同人声優", "#ネット声優", "#音声編集依頼"],
    date: "2026-12-25",
  },
];

const SEED_TEMPLATES = [
  {
    title: "①ボイス切り出し「依頼の流れ」解説",
    body: `【ボイス切り出しの依頼の流れ】
①台本と音源を共有
②切り出し
③台本照合・リネーム・フォルダ分け
④納品

詳細 → https://mso.yggdrasill-studio.com/
#宅録声優 #音声編集依頼`,
  },
  {
    title: "②宅録声優向け・作業時短＆台本照合アピール",
    body: `宅録のあと、切り出しやファイル整理で時間が溶けていませんか？

MSO Studioがボイス切り出し＋ファイリングをお受けします。
https://mso.yggdrasill-studio.com/

#宅録声優 #音声編集`,
  },
  {
    title: "③今月の受付状況アナウンス",
    body: `【今月の受付状況】
ボイス切り出し＋ファイリング、BGM・効果音制作のご依頼を受け付けています。

空き枠や納期のご相談は、サイトからお気軽にどうぞ。
https://mso.yggdrasill-studio.com/

#お仕事募集中 #音声編集依頼 #BGM制作`,
  },
  {
    title: "④BGM・効果音サンプル紹介",
    body: `BGM・効果音の制作サンプルをご紹介します。

ゲーム・同人作品・ボイス作品向けに、雰囲気に合わせた音づくりをしています。
ご依頼・ご相談はこちら → https://mso.yggdrasill-studio.com/

#BGM制作 #ゲーム音楽 #DTM`,
  },
  {
    title: "⑤制作環境・品質アピール",
    body: `台本照合、連番リネーム、フォルダ分けまで一貫対応。
ノイズや不要な無音も確認して納品します。
https://mso.yggdrasill-studio.com/

#音声編集 #宅録声優`,
  },
];

const SEED_SEARCHES = [
  {
    title: "ボイス切り出し・編集の困りごと",
    query:
      "(ボイスカット OR ボイス切り出し OR 音声編集 OR リネーム) (大変 OR 依頼 OR 探して OR 募集中) -PR -OFF -発売 -体験版",
  },
  {
    title: "宅録・ネット声優さんの最新ポスト",
    query: "(#宅録声優 OR #ネット声優 OR #同人声優) (収録 OR 納品 OR 音声編集 OR 依頼) -PR -OFF -DLsite -FANZA",
  },
  {
    title: "#音声編集依頼 の最新動向",
    query: "#音声編集依頼 -PR -OFF",
  },
  {
    title: "BGM・効果音・音声編集の制作依頼",
    query: "(BGM制作 OR 効果音 OR 音声編集) (依頼 OR 募集) -PR -OFF",
  },
];

const SEED_CHECKLIST = [
  "スパム除外検索で最新ポストを5分チェック",
  "気になる声優さん・制作者にいいね／リプ",
  "テンプレートから1本ポスト投稿",
  "巡回ボードのステータス更新",
];

export async function seedIfEmpty(stage: AppStage): Promise<void> {
  const counts = await sql<{ leads: string; templates: string; searches: string; items: string }>(
    `select
      (select count(*)::text from leads where stage = $1) as leads,
      (select count(*)::text from templates where stage = $1) as templates,
      (select count(*)::text from search_shortcuts where stage = $1) as searches,
      (select count(*)::text from checklist_items where stage = $1) as items`,
    [stage],
  );
  const row = counts[0];
  if (!row) return;

  if (row.leads === "0") {
    for (const lead of SEED_LEADS) {
      await sql(
        `insert into leads (id, stage, author_handle, x_url, category, summary, action_memo, tags, lead_date, status)
         values ($1, $2, $3, $4, $5, $6, $7, $8, $9, '未対応')`,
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
        ],
      );
    }
  }

  if (row.templates === "0") {
    for (const [index, template] of SEED_TEMPLATES.entries()) {
      await sql(
        `insert into templates (id, stage, title, body, sort_order) values ($1, $2, $3, $4, $5)`,
        [newId(), stage, template.title, template.body, index],
      );
    }
  }

  if (row.searches === "0") {
    for (const [index, search] of SEED_SEARCHES.entries()) {
      await sql(
        `insert into search_shortcuts (id, stage, title, query, sort_order) values ($1, $2, $3, $4, $5)`,
        [newId(), stage, search.title, search.query, index],
      );
    }
  }

  if (row.items === "0") {
    for (const [index, title] of SEED_CHECKLIST.entries()) {
      await sql(`insert into checklist_items (id, stage, title, sort_order) values ($1, $2, $3, $4)`, [
        newId(),
        stage,
        title,
        index,
      ]);
    }
  }
}
