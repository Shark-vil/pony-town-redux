#!/bin/sh
PONY_DEV_COMMAND=./server.sh exec node "$(dirname "$0")/tools/dev-server.cjs" "$@"
