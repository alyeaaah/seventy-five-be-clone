# SUMO Docker deployment

This workflow replaces the legacy PM2 SUMO deploy only. The existing PROD
workflow is unchanged. A push to main still triggers **both** workflows.
A PR targeting main builds and verifies a Docker image without deploying.
Manual dispatch of SUMO on main can trigger just the SUMO workflow.

## Required one-time configuration

- Github environment SUMO: retain the existing SERVER_HOST, SERVER_USER,
  and SUMO_PRIVATE_KEY secrets. SERVER_USER must be the owner of the existing
  deployment directory and have authorized noninteractive Docker access
  (currently the VPS uses the ubuntu account with existing sudo permission).
- Add SUMO_SSH_KNOWN_HOSTS to the SUMO environment. Populate the hostname/IP
  as stored in SERVER_HOST plus the server's verified SSH public host key.
  Verify the public key/fingerprint out-of-band against the existing VPS
  before adding this secret. Do not disable strict host key checking.
- The existing SUMO Compose deployment must remain at
  /home/ubuntu/docker/backend-sf-sumo with service backend, project
  backend-sf-sumo, image backend-sf-sumo:local, runtime.env and the healthy
  mysql-seventyfive and redis-sf-sumo containers. Do not run the legacy
  repository docker-compose.yml against production.
- The runtime.env is maintained on the VPS, not generated in CI or embedded
  in the image. Keep it private and update it deliberately when new
  environment variables are introduced.

## Release

The runner builds a commit-tagged image, checks its compiled files and native
dependencies, transfers it to the VPS, backs up the existing MySQL database,
and recreates only the backend service. TypeORM migrations run at startup;
Express does not start if initialization fails. The script checks Docker
health and the local health and database-backed read endpoints. It never
publishes ports, changes DNS, restarts MySQL/Redis or overwrites runtime.env.

MySQL DDL may implicitly commit. Review pending migrations for compatibility
and take a separately recoverable off-host backup before an irreversible
schema change. The per-deployment SQL backup and previous image are retained,
but are not a tested off-host backup or a guarantee of schema rollback.

## Failure and rollback

The workflow stops on unhealthy startup, failed backup, or failed smoke test.
It does not automatically restore the database or restart an older version
after a migration may have modified the schema. Inspect the deployment log,
container logs and the backup directory's deploy-images.txt. If the schema
is confirmed compatible and rollback is approved, tag the retained previous
image back to backend-sf-sumo:local and recreate just the backend with
docker compose up --detach --no-deps --no-build --pull never --force-recreate
--wait backend in the existing Compose directory. If incompatible, follow a
separately approved database recovery plan. Review local backup/image
retention and available disk space regularly.
