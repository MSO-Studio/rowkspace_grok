export const LEAD_CATEGORIES = ["依頼・困りごと", "同業・参考ポスト", "界隈トレンド"] as const;
export const LEAD_STATUSES = ["未対応", "対応済み", "保留", "見送り"] as const;

export type LeadCategory = (typeof LEAD_CATEGORIES)[number];
export type LeadStatus = (typeof LEAD_STATUSES)[number];
export type AppStage = "production" | "preview";

export type Lead = {
  id: string;
  authorHandle: string;
  xUrl: string;
  category: LeadCategory;
  summary: string;
  actionMemo: string;
  tags: string[];
  date: string;
  status: LeadStatus;
};

export type Template = {
  id: string;
  title: string;
  body: string;
  sortOrder: number;
};

export type SearchShortcut = {
  id: string;
  title: string;
  query: string;
  sortOrder: number;
};

export type ChecklistItem = {
  id: string;
  title: string;
  sortOrder: number;
};

export type DayHistory = {
  date: string;
  completed: number;
  total: number;
};

export type AppState = {
  viewerName: string;
  today: string;
  leads: Lead[];
  templates: Template[];
  searches: SearchShortcut[];
  checklist: {
    items: ChecklistItem[];
    completedIds: string[];
    history: DayHistory[];
    streak: number;
  };
};

export const HASHTAG_GROUPS = [
  {
    label: "声優・音声編集系",
    tags: [
      "#宅録声優",
      "#同人声優",
      "#ネット声優",
      "#ボイスコ",
      "#音声編集依頼",
      "#音声編集",
      "#声のお仕事",
      "#ゲーム制作",
    ],
  },
  {
    label: "BGM・DTM系",
    tags: ["#DTM", "#ゲーム音楽", "#作曲", "#BGM制作", "#お仕事募集中"],
  },
] as const;
