#!/bin/sh
set -e
# Railway / Render: paste service account JSON into GOOGLE_SERVICE_ACCOUNT_JSON
if [ -n "$GOOGLE_SERVICE_ACCOUNT_JSON" ] && [ -z "$GOOGLE_APPLICATION_CREDENTIALS" ]; then
  printf '%s' "$GOOGLE_SERVICE_ACCOUNT_JSON" > /tmp/gcp-sa.json
  export GOOGLE_APPLICATION_CREDENTIALS=/tmp/gcp-sa.json
fi
exec node server.js
