import { LEAD_CATEGORIES, LEAD_STATUSES, type LeadCategory, type LeadStatus } from "./types";

const HANDLE_RE = /^@?[A-Za-z0-9_]{1,50}$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const X_HOSTS = new Set(["x.com", "www.x.com", "twitter.com", "www.twitter.com", "mobile.x.com", "mobile.twitter.com"]);

export class InputError extends Error {
  status = 400;
  constructor(message: string) {
    super(message);
  }
}

export function asRecord(value: unknown): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new InputError("送信内容の形式が正しくありません。");
  }
  return value as Record<string, unknown>;
}

export function readString(value: unknown, label: string, max: number, required = true): string {
  if (value == null) {
    if (required) throw new InputError(`${label}を入力してください。`);
    return "";
  }
  if (typeof value !== "string") throw new InputError(`${label}の形式が正しくありません。`);
  const trimmed = value.trim();
  if (required && trimmed === "") throw new InputError(`${label}を入力してください。`);
  if (trimmed.length > max) throw new InputError(`${label}は${max}文字以内にしてください。`);
  return trimmed;
}

export function readHandle(value: unknown): string {
  const raw = readString(value, "アカウント名", 51);
  if (!HANDLE_RE.test(raw)) throw new InputError("アカウント名は英数字とアンダースコアで入力してください。");
  return raw.startsWith("@") ? raw : `@${raw}`;
}

export function readXUrl(value: unknown): string {
  const raw = readString(value, "XのURL", 500);
  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    throw new InputError("XのURLの形式が正しくありません。");
  }
  if (parsed.protocol !== "https:" || !X_HOSTS.has(parsed.hostname)) {
    throw new InputError("XのURLは https://x.com/ から始まるリンクにしてください。");
  }
  return parsed.toString();
}

export function readCategory(value: unknown): LeadCategory {
  const raw = readString(value, "カテゴリ", 40);
  if (!LEAD_CATEGORIES.includes(raw as LeadCategory)) {
    throw new InputError("カテゴリを選び直してください。");
  }
  return raw as LeadCategory;
}

export function readStatus(value: unknown): LeadStatus {
  const raw = readString(value, "ステータス", 20);
  if (!LEAD_STATUSES.includes(raw as LeadStatus)) {
    throw new InputError("ステータスを選び直してください。");
  }
  return raw as LeadStatus;
}

export function readDate(value: unknown): string {
  const raw = readString(value, "日付", 10);
  if (!DATE_RE.test(raw)) throw new InputError("日付は YYYY-MM-DD で入力してください。");
  return raw;
}

export function readTags(value: unknown): string[] {
  if (value == null || value === "") return [];
  const list = Array.isArray(value)
    ? value
    : typeof value === "string"
      ? value.split(/[、,\s]+/)
      : null;
  if (!list) throw new InputError("タグの形式が正しくありません。");
  if (list.length > 20) throw new InputError("タグは20個までにしてください。");
  return list
    .map((item) => {
      if (typeof item !== "string") throw new InputError("タグの形式が正しくありません。");
      const tag = item.trim();
      if (tag.length > 40) throw new InputError("タグは40文字以内にしてください。");
      return tag;
    })
    .filter(Boolean);
}

export function parseTagsJson(raw: string): string[] {
  try {
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === "string") : [];
  } catch {
    return [];
  }
}

export async function readJsonBody(request: Request, maxBytes = 512_000): Promise<unknown> {
  const text = await request.text();
  if (text.length > maxBytes) throw new InputError("送信データが大きすぎます。");
  if (text.trim() === "") throw new InputError("送信内容が空です。");
  try {
    return JSON.parse(text) as unknown;
  } catch {
    throw new InputError("JSONの形式が正しくありません。");
  }
}
