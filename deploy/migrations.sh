#!/bin/bash
# Refuses new migrations that would break the version in use, which goes on
# working while the next one is deployed.
#   deploy/migrations.sh BASE
# First deploy code that no longer needs the old column or table. Remove it
# with a later deployment, and say so in the migration:
#   -- nothing uses this any more
set -euo pipefail
cd "$(dirname "$(readlink -f "$0")")/.."
code=0
while read -r file; do
  grep -qiF -- "-- nothing uses this any more" "$file" && continue
  if grep -niE '\bDROP (TABLE|COLUMN|TYPE)\b|\bRENAME\b|SET NOT NULL|SET DATA TYPE|ADD COLUMN .*NOT NULL' "$file" |
    grep -viE 'ADD COLUMN .*DEFAULT'; then
    echo "^ $file would break the version in use"
    code=1
  fi
done < <(git diff --name-only --diff-filter=AM "$1...HEAD" -- 'packages/db/drizzle/*.sql')
exit "$code"
