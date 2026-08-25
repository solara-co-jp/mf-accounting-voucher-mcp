#!/bin/bash
# Claude Desktop の claude_desktop_config.json に本MCPサーバーを登録する。
# 注意: Claude Desktop は起動中に設定ファイルを上書きするため、
#       必ず Claude Desktop を完全終了（Cmd+Q）してから実行すること。
set -euo pipefail

DIR="$(cd "$(dirname "$0")/.." && pwd)"
CFG="$HOME/Library/Application Support/Claude/claude_desktop_config.json"

if pgrep -xq "Claude" 2>/dev/null; then
  echo "Claude Desktop が起動中です。Cmd+Q で完全終了してから再実行してください。" >&2
  exit 1
fi

python3 - "$CFG" "$DIR/scripts/mf-accounting-voucher-mcp.sh" <<'EOF'
import json, sys

cfg_path, script_path = sys.argv[1], sys.argv[2]
with open(cfg_path) as f:
    cfg = json.load(f)

cfg.setdefault("mcpServers", {})["mf-accounting-voucher-mcp"] = {
    "command": script_path,
    "args": [],
}

with open(cfg_path, "w") as f:
    json.dump(cfg, f, indent=2, ensure_ascii=False)

print("登録しました:", cfg_path)
print("Claude Desktop を起動すると mf-accounting-voucher-mcp が利用可能になります。")
EOF
