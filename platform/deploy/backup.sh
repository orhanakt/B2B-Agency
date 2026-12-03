#!/bin/sh
# Daily PostgreSQL backup at 03:00 (outside 08:00–20:00, NFR-14), kept for BACKUP_KEEP_DAYS days (NFR-15).
# Copy /backups to a second location (another server or object storage) as well.
set -u
mkdir -p /backups
while true; do
  if [ "$(date +%H:%M)" = "03:00" ]; then
    file="/backups/agency-$(date +%Y%m%d-%H%M).dump"
    if pg_dump --format=custom --file="$file.tmp" && mv "$file.tmp" "$file"; then
      echo "backup ok: $file"
    else
      echo "backup FAILED" >&2
      rm -f "$file.tmp"
    fi
    find /backups -name 'agency-*.dump' -mtime +"${BACKUP_KEEP_DAYS:-30}" -delete
  fi
  sleep $((60 - $(date +%S)))
done
