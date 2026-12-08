#!/bin/bash
# Installs this release only. Database/media resets are separate, explicit steps.
set -euo pipefail

if [[ $(id -u) -ne 0 ]]; then
    echo "Run with sudo bash deploy/install-files.sh --fresh-config" >&2
    exit 1
fi
if [[ $# -gt 1 || ( $# -eq 1 && ${1:-} != --fresh-config ) ]]; then
    echo "Usage: sudo bash deploy/install-files.sh [--fresh-config]" >&2
    exit 1
fi
release=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd -P)
for file in app.jar frontend/index.html deploy/backend.env.example deploy/backend.service \
    deploy/nginx-http.conf deploy/nginx-site.conf deploy/nginx-proxy.conf deploy/renew-nginx.sh; do
    [[ -f "$release/$file" ]] || { echo "Incomplete release: $file" >&2; exit 1; }
done
command -v rsync >/dev/null
command -v openssl >/dev/null
# Refuse redirected project directories before changing permissions or files.
for directory in /srv/htw /srv/htw/backend /srv/htw/frontend /etc/htw /var/lib/htw /var/lib/htw/media /var/log/htw; do
    [[ $(realpath -m "$directory") == "$directory" ]] || {
        echo "Unexpected destination: $directory; inspect its symlinks before installing." >&2
        exit 1
    }
done
if ! id htw >/dev/null 2>&1; then
    useradd --system --user-group --home-dir /var/lib/htw --no-create-home --shell /usr/sbin/nologin htw
fi
install -d -o root -g root -m 755 /srv/htw/backend /srv/htw/frontend
install -d -o root -g htw -m 750 /etc/htw
install -d -o htw -g htw -m 750 /var/lib/htw /var/lib/htw/media /var/log/htw
install -d -o root -g root -m 755 /etc/nginx/snippets /var/www/acme
install -o root -g root -m 644 "$release/app.jar" /srv/htw/backend/app.jar
rsync -a --delete --chown=root:root --chmod=D755,F644 "$release/frontend/" /srv/htw/frontend/
if [[ ! -f /etc/htw/backend.env || ${1:-} == --fresh-config ]]; then
    install -o root -g htw -m 640 "$release/deploy/backend.env.example" /etc/htw/backend.env
    secret=$(openssl rand -hex 32)
    sed -i "s/^HTW_SECRET=$/HTW_SECRET=$secret/" /etc/htw/backend.env
    echo "Created backend.env with a new application secret; fill DB_PASSWORD and SMTP_PASSWORD."
else
    echo "Kept existing backend.env; review its domain and SMTP settings."
fi
install -o root -g root -m 644 "$release/deploy/backend.service" /etc/systemd/system/htw-backend.service
install -o root -g root -m 644 "$release/deploy/nginx-proxy.conf" /etc/nginx/snippets/htw-proxy.conf
install -o root -g root -m 644 "$release/deploy/nginx-site.conf" /etc/nginx/snippets/htw-site.conf
install -o root -g root -m 644 "$release/deploy/nginx-http.conf" /etc/nginx/conf.d/htw.conf
install -d -o root -g root -m 755 /etc/letsencrypt/renewal-hooks/deploy
install -o root -g root -m 755 "$release/deploy/renew-nginx.sh" /etc/letsencrypt/renewal-hooks/deploy/htw-nginx
systemctl daemon-reload
echo "Files installed; services have not been started or reloaded. Follow DEPLOY.md."
