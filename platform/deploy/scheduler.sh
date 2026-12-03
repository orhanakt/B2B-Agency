#!/bin/sh
# Runs the scheduled jobs inside the "jobs" container (Türkiye time):
#   every minute            → emails     (FR-35)
#   minute 0, Mon–Fri       → reminders  (FR-36)
#   00:05 every day         → monthly    (FR-12, FR-34, NFR-19)
export TZ=Europe/Istanbul
cd /app
while true; do
  minute=$(date +%M); hour=$(date +%H); weekday=$(date +%u)
  npx tsx --conditions=react-server scripts/jobs.ts emails || true
  if [ "$minute" = "00" ] && [ "$weekday" -le 5 ]; then
    npx tsx --conditions=react-server scripts/jobs.ts reminders || true
  fi
  if [ "$hour" = "00" ] && [ "$minute" = "05" ]; then
    npx tsx --conditions=react-server scripts/jobs.ts monthly || true
  fi
  sleep $((60 - $(date +%S)))
done
