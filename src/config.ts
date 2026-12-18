import { readFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import * as util from "node:util";

function readEnvFile(filePath: string | undefined): NodeJS.Dict<string> {
  if (!filePath) return {};
  if (typeof util.parseEnv !== "function") {
    throw new Error("MF_ENV_FILE を使うには Node.js 20.12.0 以降が必要です。");
  }

  try {
    // 1Password のローカルマウントは名前付きパイプとして提供される。
    return util.parseEnv(readFileSync(filePath, "utf8"));
  } catch {
    throw new Error(
      "MF_ENV_FILE を読み込めませんでした。パスと 1Password のマウント状態を確認してください。"
    );
  }
}

const fileEnv = readEnvFile(process.env.MF_ENV_FILE);

function getEnv(name: string): string | undefined {
  return process.env[name] ?? fileEnv[name];
}

// MF クラウド会計 API v3
export const API_BASE = "https://api-accounting.moneyforward.com";
export const AUTHORIZE_URL = "https://api.biz.moneyforward.com/authorize";
export const TOKEN_URL = "https://api.biz.moneyforward.com/token";

// 半角スペース区切りで要求するスコープ
export const SCOPES = [
  "mfc/accounting/voucher.write",
  "mfc/accounting/journal.write",
];

export const CLIENT_ID = getEnv("MF_CLIENT_ID") ?? "";
export const CLIENT_SECRET = getEnv("MF_CLIENT_SECRET") ?? "";

export const REDIRECT_PORT = Number(getEnv("MF_REDIRECT_PORT") ?? "53682");
export const REDIRECT_URI =
  getEnv("MF_REDIRECT_URI") ?? `http://127.0.0.1:${REDIRECT_PORT}/callback`;

export const TOKEN_PATH =
  getEnv("MF_TOKEN_PATH") ??
  path.join(os.homedir(), ".mf-accounting-voucher-mcp", "tokens.json");

export const MAX_FILE_MB = Number(getEnv("MF_MAX_FILE_MB") ?? "20");

export const ALLOWED_EXT = (getEnv("MF_ALLOWED_EXT") ?? ".pdf,.jpg,.jpeg,.png")
  .split(",")
  .map((s) => s.trim().toLowerCase())
  .filter((s) => s.length > 0);

export function requireClientCredentials(): void {
  if (!CLIENT_ID || !CLIENT_SECRET) {
    throw new Error(
      "環境変数 MF_CLIENT_ID / MF_CLIENT_SECRET が設定されていません。" +
        "マネーフォワードのアプリポータルで発行した値を設定してから再実行してください。"
    );
  }
}
