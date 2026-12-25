import { json, jsonError, requireViewer } from "./auth";
import { InputError } from "./validate";
import type { AppStage } from "./api-types";

export type { AppStage };

export async function withViewer(
  request: Request,
  handler: (viewer: { stage: AppStage; name: string }) => Promise<Response>,
): Promise<Response> {
  try {
    const identity = await requireViewer(request);
    if (identity instanceof Response) return identity;
    const name = identity.kind === "person" ? identity.name || "MSO Studio" : identity.name || "APIキー";
    return await handler({ stage: identity.stage, name });
  } catch (error) {
    if (error instanceof InputError) return jsonError(error.message, error.status);
    console.error("api_error", error instanceof Error ? error.message : "unknown");
    return jsonError("処理に失敗しました。少し待ってから再度お試しください。", 500);
  }
}

export { json, jsonError };
