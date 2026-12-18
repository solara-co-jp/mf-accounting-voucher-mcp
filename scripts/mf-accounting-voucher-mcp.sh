#!/bin/bash
# mf-accounting-voucher-mcp 起動ラッパー
# MF_ENV_FILE を指定すると、マウント済みの .env を Node.js が読み込む。
# 未指定の場合は macOS キーチェーンから認証情報を取得する。
# 環境変数 MF_CLIENT_ID / MF_CLIENT_SECRET が既に設定されていればそちらを優先。
#
# キーチェーンへの登録（初回のみ）:
#   security add-generic-password -s mf-accounting-voucher-mcp -a client_id -w '（クライアントID）' -U
#   security add-generic-password -s mf-accounting-voucher-mcp -a client_secret -w '（クライアントシークレット）' -U
#
# 使い方:
#   scripts/mf-accounting-voucher-mcp.sh        # MCPサーバー起動（クライアント登録用）
#   scripts/mf-accounting-voucher-mcp.sh auth   # 初回OAuth認可
set -euo pipefail

DIR="$(cd "$(dirname "$0")/.." && pwd)"

ENTRYPOINT="$DIR/dist/index.js"
if [ "${1:-}" = "auth" ]; then
  ENTRYPOINT="$DIR/dist/auth-cli.js"
fi

if [ -n "${MF_ENV_FILE:-}" ]; then
  exec node "$ENTRYPOINT"
fi

if [ -z "${MF_CLIENT_ID:-}" ]; then
  MF_CLIENT_ID="$(security find-generic-password -s mf-accounting-voucher-mcp -a client_id -w 2>/dev/null)" || {
    echo "キーチェーンに mf-accounting-voucher-mcp / client_id が見つかりません。" >&2
    echo "  security add-generic-password -s mf-accounting-voucher-mcp -a client_id -w '（クライアントID）' -U" >&2
    echo "で登録してください。" >&2
    exit 1
  }
  export MF_CLIENT_ID
fi

if [ -z "${MF_CLIENT_SECRET:-}" ]; then
  MF_CLIENT_SECRET="$(security find-generic-password -s mf-accounting-voucher-mcp -a client_secret -w 2>/dev/null)" || {
    echo "キーチェーンに mf-accounting-voucher-mcp / client_secret が見つかりません。" >&2
    echo "  security add-generic-password -s mf-accounting-voucher-mcp -a client_secret -w '（クライアントシークレット）' -U" >&2
    echo "で登録してください。" >&2
    exit 1
  }
  export MF_CLIENT_SECRET
fi

exec node "$ENTRYPOINT"
