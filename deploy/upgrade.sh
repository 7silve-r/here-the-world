#!/bin/bash
# Upgrade an existing single-server installation; keep its environment and HTTPS configuration.
set -euo pipefail
umask 077

[[ $(id -u) -eq 0 ]] || { echo "Run with sudo bash deploy/upgrade.sh" >&2; exit 1; }
[[ $# -eq 0 ]] || { echo "Usage: sudo bash deploy/upgrade.sh" >&2; exit 1; }
release=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd -P)
case "$release/" in
    /srv/htw/backend/*|/srv/htw/frontend/*)
        echo "Extract the release outside /srv/htw before upgrading." >&2; exit 1 ;;
esac
for command in rsync tar mysqldump curl sha256sum systemctl nginx; do
    command -v "$command" >/dev/null
done
for file in "$release/app.jar" "$release/frontend/index.html" "$release/SHA256SUMS" \
    /srv/htw/backend/app.jar /etc/htw/backend.env; do
    [[ -f "$file" ]] || { echo "Required file missing: $file" >&2; exit 1; }
done
for directory in /srv/htw /srv/htw/backend /srv/htw/frontend /srv/htw/frontend/assets /etc/htw /var/lib/htw \
    /var/lib/htw/media /var/backups /var/backups/htw; do
    [[ $(realpath -m "$directory") == "$directory" ]] || {
        echo "Unexpected destination: $directory; inspect its symlinks before upgrading." >&2
        exit 1
    }
done
[[ -d "$release/frontend/assets" ]] || { echo "Frontend assets missing." >&2; exit 1; }
(cd -- "$release" && sha256sum --check SHA256SUMS)
nginx -t
for service in mysql nginx htw-backend; do
    systemctl is-active --quiet "$service"
done

install -d -o root -g root -m 700 /var/backups/htw
backup=$(mktemp -d "/var/backups/htw/upgrade-$(date +%Y%m%d-%H%M%S)-XXXXXX")
stopped=false
changed=false
started=false
on_exit() {
    local status=$?
    if [[ $status -ne 0 ]]; then
        if [[ $stopped == true && $started == false ]]; then
            if [[ $changed == true ]]; then
                install -o root -g root -m 644 "$backup/app.jar" /srv/htw/backend/app.jar
                tar -xzf "$backup/frontend.tar.gz" -C /srv/htw/frontend
            fi
            systemctl start htw-backend || true
        fi
        echo "Upgrade stopped. Backup: $backup" >&2
        echo "Inspect: sudo journalctl -u htw-backend -n 100 --no-pager" >&2
        echo "Database/media/environment/HTTPS configuration were not replaced." >&2
    fi
}
trap on_exit EXIT

echo "Pausing backend and saving a consistent backup to $backup"
systemctl stop htw-backend
stopped=true
cp -- /srv/htw/backend/app.jar "$backup/app.jar"
tar -czf "$backup/frontend.tar.gz" -C /srv/htw/frontend .
cp -- /etc/htw/backend.env "$backup/backend.env"
tar -czf "$backup/media.tar.gz" -C /var/lib/htw media
# Ubuntu's local MySQL root account normally authenticates through the Unix socket.
# Fail before replacing files if this server uses a different authentication setup.
mysqldump --user=root --protocol=socket --single-transaction --no-tablespaces \
    --default-character-set=utf8mb4 htw > "$backup/database.sql"
[[ -s "$backup/database.sql" ]]

echo "Installing application files; preserving existing hashed assets for open browser tabs."
changed=true
install -o root -g root -m 644 "$release/app.jar" /srv/htw/backend/app.jar
rsync -a --chown=root:root --chmod=D755,F644 "$release/frontend/assets/" /srv/htw/frontend/assets/
rsync -a --delete --exclude='/assets/' --chown=root:root --chmod=D755,F644 \
    "$release/frontend/" /srv/htw/frontend/
systemctl start htw-backend
started=true
echo "Waiting for backend readiness..."
for attempt in {1..30}; do
    if curl --fail --silent --connect-timeout 2 --max-time 3 \
        http://127.0.0.1:8080/api/v1/system/capabilities >/dev/null; then
        echo "Upgrade complete. Backup: $backup"
        echo "Open https://heretheworld.cn/ and refresh the page."
        exit 0
    fi
    sleep 2
done
echo "Backend readiness check failed. Do not delete the backup or reset the database." >&2
exit 1
