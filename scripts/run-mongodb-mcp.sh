#!/bin/sh
set -e
if [ -z "$MDB_MCP_CONNECTION_STRING" ]; then
  echo "mongodb-mcp-server: MDB_MCP_CONNECTION_STRING is not set" >&2
  exit 1
fi
export MDB_MCP_READ_ONLY="${MDB_MCP_READ_ONLY:-false}"
cd /app/mcp-bundle/node_modules/mongodb-mcp-server
exec node ./dist/esm/index.js
