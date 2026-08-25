#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { ALLOWED_EXT, MAX_FILE_MB } from "./config.js";
import { mfRequest, encodeId } from "./api.js";

const server = new McpServer({
  name: "mf-accounting-voucher-mcp",
  version: "0.1.0",
});

type ToolResult = {
  content: { type: "text"; text: string }[];
  isError?: boolean;
};

function ok(text: string): ToolResult {
  return { content: [{ type: "text", text }] };
}

function fail(text: string): ToolResult {
  return { content: [{ type: "text", text }], isError: true };
}

function errorText(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}

server.tool(
  "post_vouchers",
  "マネーフォワード クラウド会計の仕訳に証憑ファイル（PDF・画像）を添付する。" +
    "ファイルはローカルの絶対パスで指定し、サーバー側で読み込んでbase64送信する（ファイル内容はLLMを経由しない）。",
  {
    journal_id: z.string().describe("添付先の仕訳ID"),
    file_paths: z
      .array(z.string())
      .min(1)
      .max(10)
      .describe("添付するファイルの絶対パス（Mac）の配列。最大10件"),
  },
  async ({ journal_id, file_paths }) => {
    try {
      const voucherFiles: { file_name: string; file_data: string }[] = [];
      for (const p of file_paths) {
        if (!fs.existsSync(p)) {
          return fail(`ファイルが見つかりません: ${p}`);
        }
        const stat = fs.statSync(p);
        if (!stat.isFile()) {
          return fail(`ファイルではありません（ディレクトリ等）: ${p}`);
        }
        const ext = path.extname(p).toLowerCase();
        if (!ALLOWED_EXT.includes(ext)) {
          return fail(
            `許可されていない拡張子です: ${p}（許可: ${ALLOWED_EXT.join(", ")}）`
          );
        }
        const sizeMb = stat.size / (1024 * 1024);
        if (sizeMb > MAX_FILE_MB) {
          return fail(
            `ファイルサイズが上限（${MAX_FILE_MB}MB）を超えています: ${p}（${sizeMb.toFixed(1)}MB）`
          );
        }
        voucherFiles.push({
          // macOSはNFDでファイル名を返すことがあるため必ずNFCに正規化する
          file_name: path.basename(p).normalize("NFC"),
          file_data: fs.readFileSync(p).toString("base64"),
        });
      }

      const res = await mfRequest("POST", "/api/v3/vouchers", {
        journal_id,
        voucher_files: voucherFiles,
      });
      return ok(
        `${voucherFiles.length}件の証憑を添付しました。\nAPIレスポンス:\n${res.body}`
      );
    } catch (e) {
      return fail(errorText(e));
    }
  }
);

server.tool(
  "delete_voucher",
  "マネーフォワード クラウド会計の仕訳から証憑ファイルの添付を解除する（添付解除。ファイル自体の削除ではなく仕訳との紐付けを外す操作）。",
  {
    journal_id: z.string().describe("対象の仕訳ID"),
    voucher_file_id: z.string().describe("添付解除する証憑ファイルのID"),
  },
  async ({ journal_id, voucher_file_id }) => {
    try {
      await mfRequest("DELETE", "/api/v3/vouchers", {
        journal_id,
        voucher_file_id,
      });
      return ok(
        `証憑の添付を解除しました（journal_id: ${journal_id}, voucher_file_id: ${voucher_file_id}）`
      );
    } catch (e) {
      return fail(errorText(e));
    }
  }
);

server.tool(
  "delete_journal",
  "マネーフォワード クラウド会計の仕訳を削除する。" +
    "この操作は元に戻せません。実行前に必ずユーザーの明示的な確認を取り、" +
    "対象仕訳の内容（取引No・日付・金額・摘要）を提示してから呼び出すこと。",
  {
    id: z.string().describe("削除する仕訳のID"),
  },
  async ({ id }) => {
    try {
      await mfRequest("DELETE", `/api/v3/journals/${encodeId(id)}`);
      return ok(`仕訳を削除しました（id: ${id}）`);
    } catch (e) {
      return fail(errorText(e));
    }
  }
);

async function main(): Promise<void> {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  // stdoutはMCPプロトコル専用のため、ログはstderrに出す
  console.error("mf-accounting-voucher-mcp: stdioで起動しました");
}

main().catch((e) => {
  console.error(errorText(e));
  process.exit(1);
});
