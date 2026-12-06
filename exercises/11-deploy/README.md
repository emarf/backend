# Module 11. Docker and Kubernetes

Until now the API ran on your Mac with `pnpm api:dev`. In production nobody runs `pnpm` by
hand. The API is packed into an image, the image runs as containers, and an orchestrator
(Kubernetes) keeps several of them alive, sends them traffic, replaces them on every deploy
and stops them when there are too many. To do that, it needs the app to cooperate: to say
whether it is alive and ready, to stop cleanly when asked, to read its settings from the
environment, and to fit in a small, safe image.

This module is that cooperation, one piece per task.

## How to work

```bash
pnpm db:up
pnpm test:deploy          # all module 11 checks
pnpm test:deploy 03       # one task (api/test/deploy/03-*.deploy-spec.ts)
```

Task 03 builds a real image, so the first run takes a few minutes. Docker caches the layers, so
later runs are fast. Task 06 is a lab with no test, on Kubernetes inside Docker Desktop.

## Containers in five ideas

**An image is a frozen filesystem plus a command.** The `Dockerfile` is the recipe: start from a
base image (`node:24-slim`), copy files, run commands, set the command to start. Each line is
a layer, and Docker reuses a layer from the cache until something it depends on changes. On the
frontend it is the difference between your source and the `dist` you deploy: the image is the
build artifact, the same bytes in every environment.

**A container is a process, not a virtual machine.** It shares the host's kernel and has its own
filesystem, network and process list. Inside, your command is PID 1. When Docker or Kubernetes
stops it, PID 1 gets SIGTERM, and after a grace period, SIGKILL. If PID 1 is a shell or `pnpm`
that does not pass the signal on, your app never hears it and dies mid-request.

**Configuration comes from the environment.** The same image runs in dev, staging and
production. Only the environment variables differ: database URL, secrets, feature flags. That
is the twelve-factor rule. A secret in the image or in git is a secret everybody can read.

**Kubernetes is a loop that makes reality match a description.** You write what you want, in
YAML: "3 copies of tickets-api:1, each with 256 MiB". Kubernetes compares it with what runs and
fixes the difference: starts a pod, restarts a dead one, replaces old ones with new ones. You
never start a container yourself. React works the same way: you describe the UI, React makes the
DOM match.

**The app answers two questions: am I alive, am I ready.** Liveness: is the process stuck? If
not alive, Kubernetes restarts it. Readiness: can it take traffic right now? If not ready, the
Service stops sending it requests, but nobody kills it. Mixing them up is a classic outage.

| Piece                                | Without it                                              | Task |
| ------------------------------------ | ------------------------------------------------------- | ---- |
| Liveness and readiness               | a database outage restarts every pod in a loop          | 01   |
| Graceful shutdown                    | every deploy cuts the requests in flight                | 02   |
| A small, safe image                  | 1 GB images, root in the container, `.env` inside       | 03   |
| Compose: names, health, secrets      | the API cannot find Postgres, starts before it is ready | 04   |
| Kubernetes: replicas, probes, limits | one pod, no traffic control, one leak eats the node     | 05   |

## Tasks

### 01 · Liveness and readiness

File: [`api/src/health/health.controller.ts`](../../api/src/health/health.controller.ts). The
API has one health endpoint, and it checks the database. Kubernetes restarts a pod whose
liveness check fails. Think about what happens to ten API pods when Postgres is down for a
minute, and whether restarting them helps.

Split it in two: `GET /health` (alive: no dependencies at all) and `GET /health/ready` (ready:
the database answers, or 503).

Learn: a startup probe, for an app that boots slowly; why a readiness check should not check
_every_ dependency (if Redis is only a cache, the app can still serve without it); and
that a liveness check that is too strict causes more outages than it prevents.

### 02 · Graceful shutdown

File: [`02-graceful-shutdown.ts`](02-graceful-shutdown.ts). A small server with a slow route,
run as its own process. On SIGTERM it exits at once, and the request that was half way through
gets a broken connection. On Kubernetes that happens on every deploy, for every pod.

On SIGTERM: stop taking new connections, let the requests in flight finish, then close the
pool, and exit with 0. And add a safety net: if something hangs, exit anyway before Kubernetes
sends SIGKILL. Look at what `server.close()` does, and what its callback waits for.

Learn: how NestJS does the same (`app.enableShutdownHooks()` in our `app.setup.ts`, and
`onApplicationShutdown` in `DatabaseModule`); why a pod still gets a few requests after
SIGTERM (the Service removes it with a delay, so production apps wait a few seconds before
closing); and what SIGKILL means for a Kafka consumer in the middle of a message (module 8).

### 03 · The image

File: [`Dockerfile`](Dockerfile). It builds, and the API runs. Check the image:

```bash
docker build -f exercises/11-deploy/Dockerfile -t tickets-api .
docker images tickets-api
docker run --rm --entrypoint sh tickets-api -c 'whoami; ls -a'
```

Four problems:

1. It is huge: the full `node:24` image, the compiler, the dev dependencies and the sources.
   Build in one stage, run from another (a multi-stage build), on `node:24-slim`, with
   production dependencies only.
2. `COPY . .` takes everything: your `node_modules` from macOS, `.git`, and `.env` with your
   secrets. A `.dockerignore` decides what goes into the build. Put it next to the Dockerfile,
   named `Dockerfile.dockerignore`.
3. It runs as root. The `node` image has a user called `node`.
4. `CMD pnpm ...` starts a shell, which starts pnpm, which starts node. Who gets the SIGTERM
   from task 02? Start `node` itself, in the exec form: `CMD ["node", "..."]`.

The build needs the Prisma client: `prisma generate` writes it to `api/src/generated`, before
`nest build`.

Learn: layer caching (copy the lockfile and install before you copy the code, so a code change
does not reinstall everything); alpine vs slim (alpine uses musl, and native modules can break);
and image scanning (`docker scout`) for known vulnerabilities.

### 04 · Compose

File: [`compose.app.yml`](compose.app.yml). The API next to the databases, from your image.
Run it:

```bash
docker compose -f docker-compose.yml -f exercises/11-deploy/compose.app.yml up --build api
```

Three problems. `localhost` inside a container is the container itself: how do containers on
one compose network find each other? `depends_on` waits until Postgres has _started_, not until
it accepts connections: Postgres already has a healthcheck, use it. And the JWT secret is in a
file that goes to git: take it from the environment, from your `.env` (`${JWT_SECRET}`). Then
give the API a healthcheck of its own on `/health`. The slim image has no `curl`, but it has
`node`.

Learn: compose is for one machine (dev, CI, small projects); Kubernetes is for many; and why
`restart: unless-stopped` matters.

### 05 · Kubernetes manifests

Files: [`k8s/`](k8s). A Deployment, a Service and a ConfigMap. Five problems:

1. One replica: a deploy or a crash means downtime.
2. The Service selects pods by a label they do not have. It will have no endpoints, and every
   request gets "connection refused". The most common Kubernetes bug there is.
3. `image: tickets-api:latest`: Kubernetes always pulls `latest` from a registry, and your local
   image is not in any registry. Use a fixed tag (`tickets-api:1`) and `imagePullPolicy:
IfNotPresent`.
4. No probes and no resources. Add the probes from task 01, and `requests` and `limits` for CPU
   and memory.
5. `JWT_SECRET` is written in the manifest. Read it from a Secret (`secretKeyRef`).

Learn: what `requests` and `limits` do (the scheduler places pods by requests; over the memory
limit the container is killed, OOMKilled; over the CPU limit it is slowed); why Secrets in git
are still a problem (they are only base64: Sealed Secrets, External Secrets, a vault).

### 06 · Lab: run it on Kubernetes

No test. In Docker Desktop: Settings → Kubernetes → Enable Kubernetes, then wait for the green
light. Then:

```bash
docker build -f exercises/11-deploy/Dockerfile -t tickets-api:1 .
kubectl create secret generic tickets-api --from-literal=JWT_SECRET=change-me
kubectl apply -f exercises/11-deploy/k8s/
kubectl get pods -w                       # wait for 3/3 Running and READY 1/1
curl localhost:30080/health/ready
```

1. Kill a pod: `kubectl delete pod <name>`, and watch `kubectl get pods -w`. Who starts the new
   one?
2. Scale: `kubectl scale deployment tickets-api --replicas=5`, and back to 3.
3. Stop Postgres (`docker stop tickets-postgres`). What happens to READY? To RESTARTS? Start it
   again. This is task 01, live.
4. Deploy a new version: change something small, build `tickets-api:2`, then
   `kubectl set image deployment/tickets-api api=tickets-api:2` and watch the rolling update:
   new pods come up and get ready before old ones go.
5. Run the k6 script from module 10 against `localhost:30080` with 1 and then 3 replicas.
   Remember where module 10 ended: one Node process was the limit.

Clean up with `kubectl delete -f exercises/11-deploy/k8s/` and `kubectl delete secret
tickets-api`.

Learn: the HorizontalPodAutoscaler (more pods when CPU is high); and why the database is
usually not in Kubernetes (a managed Postgres instead), and what that means for
`max_connections` when the API scales to 20 pods (module 10).
