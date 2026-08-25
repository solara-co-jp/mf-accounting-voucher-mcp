import { API_BASE } from "./config.js";
import { getAccessToken } from "./tokens.js";

/**
 * MF APIのIDは `%2F` 等を含む「すでにパーセントエンコード済み」の文字列で
 * 返ることがあるため、二重エンコードを避ける
 */
export function encodeId(id: string): string {
  return id.includes("%") ? id : encodeURIComponent(id);
}

export interface MfResponse {
  status: number;
  body: string;
}

export async function mfRequest(
  method: string,
  path: string,
  jsonBody?: unknown
): Promise<MfResponse> {
  const doFetch = (token: string) =>
    fetch(`${API_BASE}${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        ...(jsonBody !== undefined
          ? { "Content-Type": "application/json" }
          : {}),
      },
      body: jsonBody !== undefined ? JSON.stringify(jsonBody) : undefined,
    });

  let res = await doFetch(await getAccessToken());
  if (res.status === 401) {
    // 一度だけリフレッシュして再試行
    res = await doFetch(await getAccessToken(true));
  }

  const text = await res.text();
  if (!res.ok) {
    const hint =
      res.status === 429
        ? " レート制限(429)です。時間を置いて再試行してください。"
        : "";
    throw new Error(
      `MF APIエラー: ${res.status} ${method} ${path}\n${text}${hint}`
    );
  }
  return { status: res.status, body: text };
}
