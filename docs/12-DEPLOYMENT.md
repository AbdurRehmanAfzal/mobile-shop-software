# 12 — Deployment (OOP Solutions VPS, Docker, GitHub Actions)

Decision (ADR-008, ADR-013): the SaaS runs on the owner's existing **Hostinger VPS**, next to oopsolutions.com, n8n and the voice agent. It follows the same pattern as the website (`oop-solutions/website/deploy`, `oop-solutions/plan/07-infrastructure.md`):
- **Traefik** (`n8n-traefik-1`, Docker network `n8n_default`) already owns ports 80/443 and gets the HTTPS certificates. Our stack opens **no ports**; the `web` container joins `n8n_default` with Traefik labels.
- **GitHub Actions** deploys over SSH as the restricted `deploy` user, which may run exactly one command: `/opt/mobileshop/deploy.sh`.

## Stack (`deploy/docker-compose.yml`, project name `mobileshop`)
| Container | Image | Role |
|---|---|---|
| `db` | postgres:16-alpine | Data (volume `mobileshop_pgdata`); only on the stack's `internal` network |
| `backend` | `ghcr.io/abdurrehmanafzal/mobile-shop-backend:<sha>` (`backend/Dockerfile`) | FastAPI; runs `alembic upgrade head` on start; uploads in volume `mobileshop_uploads`; alias `mobileshop-backend` |
| `web` | `ghcr.io/abdurrehmanafzal/mobile-shop-web:<sha>` (`deploy/web.Dockerfile`) | Caddy on :80: the built React app + `/api`, `/health` → backend. Traefik in front does HTTPS |

## Pipeline
```
push develop / PR ──> CI (ci.yml)
    backend: ruff, pytest (SQLite), alembic up/down/up on PostgreSQL 16
    frontend: typecheck, vitest, build
    stack: production images run together on the runner + deploy/ci/smoke.sh
           (health, app page, signup, seeded catalogue, person, phone, report)

push main (release) ──> Deploy (deploy.yml)
    CI (same jobs) → build + push images to ghcr.io (tag = commit sha, and latest)
    → ssh deploy@VPS "sudo -n /opt/mobileshop/deploy.sh <sha>"
         pull → up -d → wait for /health → keep, or roll back to the previous tag
    → optional check of vars.APP_URL/health
```
Releases: merge `develop` into `main` and push `main` (the owner decides when).

## One-time setup
1. **Domain**: choose the address (e.g. `mobileshop.oopsolutions.com`). Hostinger DNS: A record → the VPS IP (Hostinger panel).
2. **SSH key for CI** (if the website's key is reused, skip): `ssh-keygen -t ed25519 -f ~/.ssh/mobileshop_deploy -C deploy@github`; add the public key to `/home/deploy/.ssh/authorized_keys` on the VPS.
3. **On the VPS, as root** (the `deploy` user and Traefik already exist):
   ```
   git clone --depth 1 https://github.com/AbdurRehmanAfzal/mobile-shop-software.git /tmp/ms
   bash /tmp/ms/deploy/setup-vps.sh        # /opt/mobileshop, .env with fresh passwords, sudoers rule, nightly backup
   nano /opt/mobileshop/.env               # APP_DOMAIN, SUPERUSER_PHONES
   docker login ghcr.io -u AbdurRehmanAfzal  # only if the images are private (token with read:packages)
   ```
4. **GitHub** (repo → Settings → Secrets and variables → Actions): secrets `VPS_HOST=<VPS IP>`, `VPS_USER=deploy`, `VPS_SSH_KEY`; variable `APP_URL=https://<domain>`.
5. **First release**: merge develop → main and push, or run the Deploy workflow by hand. Watch: `docker compose -f /opt/mobileshop/docker-compose.yml logs -f backend`.
6. **First login** (signup is closed, so make it on the server; it asks for the password without echoing it):
   ```
   cd /opt/mobileshop && docker compose exec backend python -m app.cli create-owner
   ```
   Use the number that is in `SUPERUSER_PHONES`. Then open `https://<domain>`, log in, and open customer shops from More → Super admin.

## Day to day
- Status: `cd /opt/mobileshop && docker compose ps`
- Logs: `docker compose logs --tail 100 backend`
- Current version: `cat /opt/mobileshop/.current-tag`
- Roll back by hand: `sudo /opt/mobileshop/deploy.sh <older sha>` (note: migrations are not undone; a rollback across a schema change needs a DB restore)

## WhatsApp Business API (automatic sending)
Without it every message (receipt, reminder, night report) waits in More → Messages with a wa.me
link the shopkeeper taps. To send by itself:
1. Meta Business → WhatsApp → add a business phone number; note the **Phone number ID** and make a
   **permanent system-user token** with `whatsapp_business_messaging`.
2. In `/opt/mobileshop/.env`: `WHATSAPP_TOKEN=...`, `WHATSAPP_PHONE_ID=...`, then
   `IMAGE_TAG=$(cat .current-tag) docker compose --env-file .env up -d backend` (keep `IMAGE_TAG`: without it compose starts the `latest` image, which after a rollback is the failed release).
3. Meta allows free text only within 24 h of the customer's last message. Messages the shop starts
   (reminders, receipts, the night report) need **approved templates**: create one per key with a
   single `{{1}}` body parameter and map them in `WHATSAPP_TEMPLATES`, e.g.
   `{"udhaar_reminder":{"name":"udhaar_reminder_ur","lang":"ur"},"daily_report":{"name":"daily_report_ur","lang":"ur"}}`.
   Keys without a mapping are sent as plain text (works for test numbers and inside the window).
4. The backend's in-process clock (`modules/notifications/scheduler.py`) ticks every minute: night
   reports and reminders at each shop's time, queued messages sent in order; failures stay on the
   row with the reason (More → Messages shows "Failed"). `SCHEDULER_ENABLED=false` turns it off.

## Backups
`setup-vps.sh` installs a cron job (02:30): `pg_dump` + uploads to `/opt/mobileshop-backups` (`deploy/backup.sh`): the database is kept 14 days, photos the newest 3 nights once the off-server copy of that night is made (otherwise 14 days; ADR-182). With `RCLONE_REMOTE` set in `/opt/mobileshop/.env`, the same job copies each night's files to Google Drive (kept 30 days there).

**One-time Google Drive setup (on the VPS, as root):**
1. Install rclone: `curl https://rclone.org/install.sh | bash`
2. `rclone config` → `n` (new remote) → name `gdrive` → storage `drive` → leave client id/secret empty → scope `1` (full) → "Use web browser to automatically authenticate?" **n** → it prints a command `rclone authorize "drive" "..."`: run that on your own PC (install rclone there too), log in to the Google account in the browser, copy the token it prints back into the VPS prompt → finish.
3. Encrypt it (the backup has CNIC photos): `rclone config` → `n` → name `gdrive-safe` → storage `crypt` → remote `gdrive:mobileshop-backups` → filename encryption `standard` → choose two strong passwords. **Keep both passwords safe**: without them the backups cannot be opened.
4. Get the newest backup script and switch it on:
   ```
   curl -fsSL https://raw.githubusercontent.com/AbdurRehmanAfzal/mobile-shop-software/main/deploy/backup.sh -o /opt/mobileshop/backup.sh && chmod +x /opt/mobileshop/backup.sh
   echo 'RCLONE_REMOTE=gdrive-safe:' >> /opt/mobileshop/.env
   /opt/mobileshop/backup.sh      # run once now; the last line says "offsite copy ok"
   rclone ls gdrive-safe: | tail   # the files are in Drive (encrypted names there)
   ```

**In the control room (ADR-172):** "Backup of the whole software" lists these files (the folder is mounted read-only into the backend as `/data/backups`), warns when no database backup is newer than a day, downloads one, and "Back up now" writes a fresh `db-…-now.dump` into the uploads volume (`_provider/backups/`, newest 3 kept). Keep a copy of `/opt/mobileshop/.env` with the backups: a restore on another server needs the same `SECRET_KEY`.

Restore:
```
cd /opt/mobileshop
docker compose exec -T db pg_restore -U mobileshop -d mobileshop --clean < /opt/mobileshop-backups/db-YYYYMMDD-HHMM.dump
```

## Production safeguards in code
- `APP_ENV=prod` refuses to start with the default `SECRET_KEY` and hides `/docs`.
- CORS limited to `https://APP_DOMAIN` (+ Capacitor origins).
- `PUBLIC_SIGNUP=false`: only the super user opens shops.
- Caddy: HSTS, nosniff, frame and referrer policy, camera allowed only for this site (IMEI scan, ID photos); 10 MB upload limit.

## Status
- Live since 2026-10-27 at https://mobileshop.oopsolutions.com (first deploy 6cec924). CI stack job and deploy green.
- Live camera scanning needs HTTPS: test it on the live domain.
