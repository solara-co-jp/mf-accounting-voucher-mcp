import fs from "node:fs";
import path from "node:path";
import {
  TOKEN_URL,
  TOKEN_PATH,
  CLIENT_ID,
  CLIENT_SECRET,
  requireClientCredentials,
} from "./config.js";

export interface Tokens {
  access_token: string;
  refresh_token?: string;
  /** epoch ms（expires_in の60秒前倒し） */
  expires_at: number;
  scope?: string;
  token_type?: string;
}

export function loadTokens(): Tokens | null {
  try {
    return JSON.parse(fs.readFileSync(TOKEN_PATH, "utf8")) as Tokens;
  } catch {
    return null;
  }
}

export function saveTokens(tokens: Tokens): void {
  fs.mkdirSync(path.dirname(TOKEN_PATH), { recursive: true });
  fs.writeFileSync(TOKEN_PATH, JSON.stringify(tokens, null, 2), {
    mode: 0o600,
  });
}

interface TokenResponse {
  access_token: string;
  refresh_token?: string;
  expires_in: number;
  scope?: string;
  token_type?: string;
}

export async function tokenRequest(
  params: Record<string, string>
): Promise<Tokens> {
  requireClientCredentials();
  // MFのトークンエンドポイントは client_secret_basic を要求する
  // （client_secret をボディに入れる方式は invalid_client で拒否される）
  const basic = Buffer.from(`${CLIENT_ID}:${CLIENT_SECRET}`).toString("base64");
  const body = new URLSearchParams(params);
  const res = await fetch(TOKEN_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      Authorization: `Basic ${basic}`,
    },
    body,
  });
  const text = await res.text();
  if (!res.ok) {
    throw new Error(`トークンリクエストに失敗しました (${res.status}): ${text}`);
  }
  const json = JSON.parse(text) as TokenResponse;

  // refresh_token をローテーションしない実装への対策:
  // レスポンスに含まれない場合は既存の refresh_token を引き継ぐ
  const prev = loadTokens();
  const tokens: Tokens = {
    access_token: json.access_token,
    refresh_token: json.refresh_token ?? prev?.refresh_token,
    expires_at: Date.now() + (Number(json.expires_in) - 60) * 1000,
    scope: json.scope,
    token_type: json.token_type,
  };
  saveTokens(tokens);
  return tokens;
}

export async function getAccessToken(forceRefresh = false): Promise<string> {
  const tokens = loadTokens();
  if (!tokens) {
    throw new Error(
      "トークンが保存されていません。`pnpm run auth` で認可を完了してください。"
    );
  }
  if (!forceRefresh && Date.now() < tokens.expires_at) {
    return tokens.access_token;
  }
  if (!tokens.refresh_token) {
    throw new Error(
      "refresh_token がありません。`pnpm run auth` を再実行してください。"
    );
  }
  const refreshed = await tokenRequest({
    grant_type: "refresh_token",
    refresh_token: tokens.refresh_token,
  });
  return refreshed.access_token;
}
