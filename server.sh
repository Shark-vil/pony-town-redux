#!/bin/sh

if ! command -v node >/dev/null 2>&1; then
    echo 'Node.js 24.15 or newer in the 24.x series is required. Install it and add it to PATH.' >&2
    exit 127
fi

exec node "$(dirname "$0")/tools/server-manager.cjs" "$@"
