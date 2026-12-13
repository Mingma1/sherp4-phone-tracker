#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
# pandacode-preview: http://127.0.0.1:3000
exec npm run dev
