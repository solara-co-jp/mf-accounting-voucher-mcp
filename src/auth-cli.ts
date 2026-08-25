import http from "node:http";
import crypto from "node:crypto";
import { spawn } from "node:child_process";
import {
  AUTHORIZE_URL,
  CLIENT_ID,
  REDIRECT_PORT,
  REDIRECT_URI,
  SCOPES,
  TOKEN_PATH,
  requireClientCredentials,
} from "./config.js";
import { tokenRequest } from "./tokens.js";

function htmlPage(title: string, message: string): string {
  return `<!doctype html><html lang="ja"><head><meta charset="utf-8"><title>${title}</title></head>
<body style="font-family: sans-serif; margin: 3em;"><h1>${title}</h1><p>${message}</p></body></html>`;
}

function openBrowser(url: string): void {
  const cmd =
    process.platform === "darwin"
      ? { command: "open", args: [url] }
      : process.platform === "win32"
        ? { command: "cmd", args: ["/c", "start", "", url] }
        : { command: "xdg-open", args: [url] };
  try {
    const child = spawn(cmd.command, cmd.args, {
      stdio: "ignore",
      detached: true,
    });
    child.on("error", () => {
      // ブラウザを開けなくてもエラーにしない（URLは表示済み）
    });
    child.unref();
  } catch {
    // 同上
  }
}

async function main(): Promise<void> {
  try {
    requireClientCredentials();
  } catch (e) {
    console.error(e instanceof Error ? e.message : String(e));
    process.exit(1);
  }

  const state = crypto.randomBytes(16).toString("hex");

  const authorizeUrl = new URL(AUTHORIZE_URL);
  authorizeUrl.searchParams.set("response_type", "code");
  authorizeUrl.searchParams.set("client_id", CLIENT_ID);
  authorizeUrl.searchParams.set("redirect_uri", REDIRECT_URI);
  authorizeUrl.searchParams.set("scope", SCOPES.join(" "));
  authorizeUrl.searchParams.set("state", state);

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url ?? "/", `http://127.0.0.1:${REDIRECT_PORT}`);
    if (url.pathname !== "/callback") {
      res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
      res.end("Not Found");
      return;
    }

    const errorParam = url.searchParams.get("error");
    if (errorParam) {
      const desc = url.searchParams.get("error_description") ?? "";
      res.writeHead(400, { "Content-Type": "text/html; charset=utf-8" });
      res.end(
        htmlPage("認可エラー", `認可サーバーからエラーが返されました: ${errorParam} ${desc}`)
      );
      console.error(`認可エラー: ${errorParam} ${desc}`);
      server.close();
      process.exit(1);
    }

    const returnedState = url.searchParams.get("state");
    if (returnedState !== state) {
      res.writeHead(400, { "Content-Type": "text/html; charset=utf-8" });
      res.end(
        htmlPage("state 不一致", "state パラメータが一致しません。認可をやり直してください。")
      );
      console.error("state パラメータが一致しません。認可をやり直してください。");
      server.close();
      process.exit(1);
    }

    const code = url.searchParams.get("code");
    if (!code) {
      res.writeHead(400, { "Content-Type": "text/html; charset=utf-8" });
      res.end(htmlPage("エラー", "code パラメータがありません。"));
      return;
    }

    try {
      await tokenRequest({
        grant_type: "authorization_code",
        code,
        redirect_uri: REDIRECT_URI,
      });
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      res.end(
        htmlPage(
          "認可完了",
          "トークンを保存しました。このタブを閉じて、ターミナルに戻ってください。"
        )
      );
      console.log(`認可が完了しました。トークンを保存しました: ${TOKEN_PATH}`);
      server.close();
      process.exit(0);
    } catch (e) {
      res.writeHead(500, { "Content-Type": "text/html; charset=utf-8" });
      res.end(
        htmlPage("トークン交換エラー", e instanceof Error ? e.message : String(e))
      );
      console.error(e instanceof Error ? e.message : String(e));
      server.close();
      process.exit(1);
    }
  });

  server.listen(REDIRECT_PORT, "127.0.0.1", () => {
    console.log("ブラウザで以下のURLを開いて認可してください:");
    console.log("");
    console.log(`  ${authorizeUrl.toString()}`);
    console.log("");
    console.log(`コールバック待機中: ${REDIRECT_URI}`);
    openBrowser(authorizeUrl.toString());
  });

  server.on("error", (e) => {
    console.error(`ローカルサーバーの起動に失敗しました: ${e.message}`);
    process.exit(1);
  });
}

void main();
