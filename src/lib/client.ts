import type { AppState } from "./types";

export async function fetchState(): Promise<AppState> {
  return requestJson<AppState>("/api/state");
}

export async function sendJson<T = AppState>(path: string, method: string, body?: unknown): Promise<T> {
  return requestJson<T>(path, {
    method,
    headers: { "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, { ...init, cache: "no-store" });
  const data = (await response.json().catch(() => null)) as { error?: string } | T | null;
  if (!response.ok) {
    const message =
      data && typeof data === "object" && "error" in data && typeof data.error === "string"
        ? data.error
        : "通信に失敗しました。";
    throw new Error(message);
  }
  return data as T;
}
