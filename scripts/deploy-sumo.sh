#!/usr/bin/env bash
# Invoked by GitHub Actions over SSH after loading the commit-tagged image.
set -Eeuo pipefail
umask 077
sha=${1:?Usage: deploy-sumo.sh COMMIT_SHA}
[[ "$sha" =~ ^[0-9a-f]{40}$ ]] || { echo "Invalid commit SHA" >&2; exit 2; }
deploy_dir=/home/ubuntu/docker/backend-sf-sumo
cd "$deploy_dir"
test -f compose.yaml && test -s runtime.env
exec 9> .deploy.lock
flock -n 9 || { echo "Another SUMO deployment is running" >&2; exit 1; }

docker() { sudo -n docker "$@"; }
project=backend-sf-sumo
compose() { docker compose --project-name "$project" -f compose.yaml "$@"; }
candidate="backend-sf-sumo:$sha"
current="backend-sf-sumo:local"
# Fail closed rather than touching containers on the wrong server.
test "$(docker inspect --format '{{index .Config.Labels "com.docker.compose.project"}}' backend-sf-sumo)" = "$project"
test "$(docker inspect --format '{{index .Config.Labels "com.docker.compose.service"}}' backend-sf-sumo)" = backend
test "$(docker inspect --format '{{.State.Health.Status}}' mysql-seventyfive)" = healthy
test "$(docker inspect --format '{{.State.Health.Status}}' redis-sf-sumo)" = healthy
test "$(docker inspect --format '{{.Config.Image}}' backend-sf-sumo)" = "$current"
old_id=$(docker inspect --format '{{.Image}}' backend-sf-sumo)
new_id=$(docker image inspect --format '{{.Id}}' "$candidate")
test "$(docker image inspect --format '{{index .Config.Labels "org.opencontainers.image.revision"}}' "$candidate")" = "$sha"

# Back up production data before a startup that can run TypeORM migrations.
stamp=$(date -u +%Y%m%dT%H%M%SZ)
backup_dir="/home/ubuntu/backups/sumo-deploy-${stamp}-${sha:0:12}"
mkdir -m 700 "$backup_dir"
backup="$backup_dir/seventyfive.sql.gz"
docker exec mysql-seventyfive sh -ec '
  export MYSQL_PWD="$(cat "$MYSQL_ROOT_PASSWORD_FILE")"
  exec mysqldump -uroot --single-transaction --quick --routines --events --triggers --no-tablespaces --set-gtid-purged=OFF --databases seventyfive
' | gzip -c > "$backup"
gzip -t "$backup"
(cd "$backup_dir" && sha256sum seventyfive.sql.gz > SHA256SUMS && sha256sum -c SHA256SUMS)
test -s "$backup"
rollback="backend-sf-sumo:rollback-${stamp}"
docker image tag "$old_id" "$rollback"
printf 'previous_image=%s\nnew_image=%s\nrollback_tag=%s\n' "$old_id" "$new_id" "$rollback" > "$backup_dir/deploy-images.txt"
echo "Verified database backup: $backup"
echo "Previous backend image kept as $rollback"

docker image tag "$new_id" "$current"
# Keep MySQL and Redis running. The backend initializes TypeORM (migrationsRun:
# true) before Express starts; unsuccessful migrations prevent a healthy start.
if ! compose up --detach --no-deps --no-build --pull never --force-recreate --wait --wait-timeout 240 backend; then
  echo "SUMO failed to become healthy. Review migrations and logs before rolling back; MySQL DDL may be irreversible." >&2
  echo "Backup: $backup; previous image: $rollback" >&2
  exit 1
fi
test "$(docker inspect --format '{{.Image}}' backend-sf-sumo)" = "$new_id"
curl --fail --silent --show-error --max-time 10 --retry 2 --output /dev/null http://127.0.0.1:3000/api/health
curl --fail --silent --show-error --max-time 10 --retry 2 --output /dev/null http://127.0.0.1:3000/api/public/award-seasons/upcoming
echo "SUMO deployed $sha; backend health and database read passed."
