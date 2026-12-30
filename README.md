# React Kafka Control Center UI

A React 19 web console to manage the **Kafka producer service** and the **Kafka consumer service** of
[`spring-boot-kafka-control-center-service`](../spring-boot-kafka-control-center-service).

## Contents

1. [Backend service](#backend-service)
2. [Features](#features)
3. [Quick start](#quick-start)
4. [How to use the app](#how-to-use-the-app)
5. [Run with Docker](#run-with-docker)
6. [Configuration](#configuration)
7. [Backend APIs used](#backend-apis-used)
8. [Testing](#testing)
9. [Troubleshooting](#troubleshooting)
10. [Project structure](#project-structure)
## Backend service

This UI manages the **spring-boot-kafka-control-center-service** project (folder `..\spring-boot-kafka-control-center-service`, keep it next to this project):

| Module | Port | Role |
|--------|------|------|
| `kafka-producer-service` | 8081 | Publishing and Kafka administration API (HTTP Basic) |
| `kafka-consumer-service` | 8082 | Event storage, orders and listener control API |

The **Settings** page repeats this reference with links to each module's Swagger UI, OpenAPI JSON and health endpoint, and the footer shows the backend name. The full API documentation is in the backend README.

## Features

| Page | Backend | What you can do |
|------|---------|-----------------|
| Dashboard | both | Service health (polled every 10 s), counters, processed vs failed, events by type, events per hour chart, cluster health |
| Cluster | producer | Brokers, controller, under-replicated and offline partitions, searchable broker configuration |
| Topics | producer | List, search, create, delete. In the details drawer: partitions and offsets, **edit configs**, **add partitions**, **purge messages** |
| Publish | producer | Single message (SYNC/ASYNC), bulk publish (1-500, partition distribution), order scenario with `FAIL-*` / `FLAKY-*` presets for retry and dead-letter demos |
| Message Inspector | producer | Read messages by topic, partition and offset without committing offsets |
| Consumer Groups | producer | State, members, assignments, lag per partition, **reset offsets** with a **preview**, **skip a message**, delete group |
| Stored Events | consumer | Paged, sortable events, status tabs, **advanced filters**, lookup by event ID, **request flow** by correlation ID, live refresh, **why events fail** (failures grouped by cause), **replay** one or all failed events, **export** to CSV or JSON |
| Orders | consumer | Orders created from `ORDER_CREATED` events with totals, customer filter, sorting and **export** to CSV or JSON |
| Listeners | consumer | **Pause, resume, stop and start** the consumer's Kafka listeners |
| Settings | - | Service URLs, admin credentials, connection test, backend reference and the **effective configuration** of both services |

Typical flow to replay a topic: **Listeners** (stop the listener, group becomes EMPTY) â†’ **Consumer Groups**
(reset offsets to earliest) â†’ **Listeners** (start again) â†’ watch **Stored Events**.

### Look and feel

- **Header** with breadcrumb, live Producer/Consumer status, clock, re-check button and appearance menu.
- **Themes**: Light, Dark or Auto (follows the OS) and five accent colors. Saved in `localStorage` and applied before first paint.
- **Footer** with version and links to Swagger UIs, Grafana (3000), Kafka UI (8085), Prometheus (9090) and Kibana (5601).
- **Effects**: animated background, scroll progress bar, cursor spotlight on cards, animated counters, bars and charts,
  sliding navigation pill, spring transitions. Reduced motion is respected. Below 900 px the sidebar is a drawer.

### Error handling

- A sticky banner explains which service is down and retries every 10 s.
- Messages match the cause: service unreachable (with a CORS hint), timeout, 401 wrong credentials, 403 operation disabled,
  404, 409 conflict (for example a group that still has members), 400 validation with field errors, 502/503/504 Kafka or
  database unavailable, 5xx.
- Every widget fails on its own with a "Try again" button. A render error boundary protects the whole app.

### React features used

`useActionState` (forms), `useOptimistic` (topic delete), `useDeferredValue` (search), `useEffectEvent` (polling hook),
`use(Context)`, `<title>` hoisting, `Suspense` with lazy routes. Animations use [Motion](https://motion.dev).

## Quick start

Prerequisites: Node.js 20.19+ (developed with Node 26) and the backend running.

```powershell
# 1. backend (producer 8081, consumer 8082, Kafka, PostgreSQL, Grafana, ...)
cd ..\spring-boot-kafka-control-center-service
docker compose up --build -d

# 2. UI
cd ..\react-kafka-control-center-ui
npm install
npm run dev          # http://localhost:5173
```

| Command | Purpose |
|---------|---------|
| `npm run dev` | Dev server on port **5173** |
| `npm run build` | Type check and production build into `dist/` |
| `npm run preview` | Serve the production build on port **4173** |
| `npm run typecheck` | TypeScript check only |

The backend creates `demo_events`, `demo_events_retry` and `demo_events_dlt` automatically when it starts
(`KAFKA_BOOTSTRAP_TOPICS=true` is the Docker Compose default). Further topics can be created in the UI (**Topics â†’ New topic**).

## How to use the app

Open http://localhost:5173 (dev) or http://localhost:4173 (Docker). First open **Settings** and check the two service
URLs and the admin password (`kafka-admin` / `admin` in the demo stack), then press **Test** for each service.

The header always shows the live status of both services. A red banner appears when a service stops answering and
disappears by itself when it is back.

### Dashboard

Live overview. Service cards show UP, DEGRADED or NOT RESPONDING with the Kafka and database components. The counters
show topics, consumer groups, stored events and events consumed since the consumer started. **Processing outcome** splits
processed from failed events, **Events by type** counts by event type, **Events per hour** charts the last 24 hours
(green processed, red failed, hover a bar for the numbers) and **Kafka cluster** shows broker count and partition health.
Use the quick action buttons to jump to the common pages.

### Cluster

Brokers, the controller and cluster health. Under-replicated or offline partitions turn the banner red. **Configuration**
opens the effective settings of a broker. "Hide defaults" shows only values that were set explicitly. Sensitive values are
shown as `hidden`.

### Topics

- **Search** filters by name. "Show internal topics" includes `__consumer_offsets`.
- **New topic**: name (letters, digits, `.`, `_`, `-`), partitions, replication factor (cannot exceed the broker count,
  which is 1 in the demo) and optional retention in days.
- **Details** opens a drawer with partitions (leader, replicas, ISR, begin and end offset, message count) and the topic
  configuration. Below it, **Manage**:
  - **Configuration**: edit common settings (`retention.ms`, `cleanup.policy`, ...) or add any other setting. Clearing a
    field and saving restores the broker default.
  - **Add partitions**: raises the partition count. Partitions can never be removed, and messages with the same key can
    land in a different partition afterwards.
  - **Purge messages**: deletes messages but keeps the topic (all partitions, or one partition before an offset).
- **Delete** removes a topic. Delete, purge and group delete need `KAFKA_ADMIN_DELETE_ENABLED=true` on the producer.
  Without it the UI shows "Operation disabled" and the topic reappears in the list.

### Publish

Three tabs:

- **Single message**: topic (empty means `demo_events`), key, event type, mode and a JSON payload. Messages with the same
  key always go to the same partition. **SYNC** waits for the broker and shows partition and offset. **ASYNC** returns at
  once with status ACCEPTED. **Format** pretty-prints the JSON, **Sample** inserts a new sample with a unique order ID.
- **Bulk**: set a count (1-500) and press **Generate sample**, or paste your own JSON array. The result shows how many
  messages succeeded and the **partition distribution**.
- **Order scenario**: calls `POST /api/orders`, `POST .../offsets/reset/preview`, `POST .../offsets/skip`, `GET /api/kafka/config`. The consumer stores orders with a **unique order ID**, so publishing the
  same `orderId` twice fails the second time. The presets decide how the consumer behaves:
  - **Normal order** (`PROD-101`): processed.
  - **Always fails** (`FAIL-*`): retried, then moved to the dead-letter topic and shown as FAILED.
  - **Flaky** (`FLAKY-*`): fails on the first attempts and succeeds on the retry topic.

### Message Inspector

Reads messages straight from Kafka with a throw-away consumer that never joins a group and never commits offsets.
Choose a topic, optionally a partition and start offset, and a limit (1-100). Without an offset you get the latest
messages. Expand a row for the JSON value and headers. Kafka only keeps messages for the retention period, and offsets
older than the oldest retained message are moved forward.

### Consumer Groups

Lists groups with their state (STABLE, EMPTY, ...). Open a group for members, assigned partitions and **lag** per
partition (committed offset against the end of the partition). Lag refreshes every 8 seconds. Under **Manage**:

- **Reset offsets** moves the committed offsets to Earliest (replay everything retained), Latest (skip the backlog), a
  specific offset, or the first message at or after a date and time. Optionally limit it to one partition. Kafka only
  accepts this while the group has no active members: stop the listener first (see Listeners). Tick the confirmation box
  to enable the button.
- **Preview** (next to *Reset offsets*) shows, without changing anything, the previous and new offset of every partition,\n  how many messages would be skipped or replayed, and whether the reset could be applied right now.\n- **Skip a message** moves the group past the **next** message of one partition, for example a message that keeps failing\n  and blocks the consumer. The skipped message is not processed. The group must be EMPTY.\n- **Delete group** removes an empty group (needs `KAFKA_ADMIN_DELETE_ENABLED=true`).

### Stored Events

Everything the consumer saved in PostgreSQL.

- Tabs **All / Processed / Failed**, sortable columns and paging (10-100 per page). **Live** refreshes every 4 seconds.
- **Filters**: event type, topic, partition, received from/until, correlation ID, and text contained in the event ID or
  payload. Filters combine with AND. The badge on the button shows how many are active.
- **Find by event ID** opens one event directly.
- Click a row for the details: status, Kafka topic/partition/offset, correlation ID, timestamps, the **error message** of
  a failed event and the payload. **Request flow** lists every event with the same correlation ID so you can follow one
  request across retries and the dead-letter topic.

#### Fixing failed events

1. Open **Stored Events â†’ Failed**. The card **Why events fail** groups the failures by cause, most frequent first (ids and
   numbers in the message are replaced by placeholders so similar errors count together). **Open example** shows one event.
2. Fix the cause (for example remove the duplicate order, or fix and redeploy the consumer).
3. **Replay**: in an event's details press **Replay**, or press **Replay failed events** to send the oldest failed events
   back (optionally one event type, 1-100 at a time). The event keeps its id. If it now succeeds its row becomes PROCESSED,
   if it fails again it stays FAILED with the latest error. Replay needs the admin credentials from Settings.
4. Only FAILED events can be replayed. Events whose original message was unreadable (`INVALID-...`) cannot.

#### Export

**CSV** and **JSON** in the page header download the events of the **current tab and filters** (at most 10,000 rows). The CSV
opens in Excel with correct characters and text that starts with `=`, `+`, `-` or `@` is neutralised so it cannot run as a
formula. The same buttons on **Orders** download the orders of the selected customer, or all orders.

### Orders

Orders the consumer created from `ORDER_CREATED` events: total orders, unique customers, total amount and average order.
Filter by customer ID and sort by any column.

### Listeners

The consumer's Kafka listeners (`events-single-listener`, `events-retry-listener`, `events-dlt-listener`) with state and
assigned partitions. These actions use the admin credentials from Settings:

| Action | Effect |
|--------|--------|
| **Pause** | Stops fetching but keeps the group membership. Messages wait in Kafka and **lag grows** |
| **Resume** | Continues after a pause. Lag drains |
| **Stop** | Leaves the group. After a few seconds the group is **EMPTY**, which allows an offset reset |
| **Start** | Rejoins the group and continues (also clears a leftover pause) |

**Replay recipe**: Listeners â†’ Stop â†’ wait until Consumer Groups shows EMPTY â†’ Reset offsets to Earliest â†’ Listeners â†’
Start â†’ watch Stored Events. Events that are already stored are ignored as duplicates.

### Settings

Service URLs, admin username and password, the connection **Test**, a "Remember password" option and **Reset to
defaults**. The password stays in `sessionStorage` (cleared when the browser closes) unless you tick "Remember". The
"Backend service" card names the backend project and links to each module's Swagger UI, OpenAPI JSON and health endpoint.

### Header and footer

Header: breadcrumb, service status, clock, re-check button and the appearance menu (Light/Dark/Auto and five accent
colors). Footer: links to Swagger, Grafana, Kafka UI, Prometheus and Kibana.
## Run with Docker

The image is built in two stages: Node builds the bundle, nginx serves it (SPA routing, gzip, long-lived cache for
hashed assets, health endpoint). No Node is needed on the host.

```powershell
cd react-kafka-control-center-ui
docker compose up --build -d      # http://localhost:4173
docker compose logs -f
docker compose down
```

Or without compose:

```powershell
docker build -t kafka-demo/react-kafka-control-center-ui:1.0.0 .
docker run -d --name kafka-control-center-ui -p 4173:80 `
  -e PRODUCER_URL=http://localhost:8081 -e CONSUMER_URL=http://localhost:8082 `
  kafka-demo/react-kafka-control-center-ui:1.0.0
```

| Variable | Default | Meaning |
|----------|---------|---------|
| `UI_PORT` | `4173` | Host port (compose only). **Use 4173 or 5173**, or add your origin to the backend `CORS_ALLOWED_ORIGINS` |
| `PRODUCER_URL` | `http://localhost:8081` | Producer base URL **as the browser sees it** |
| `CONSUMER_URL` | `http://localhost:8082` | Consumer base URL **as the browser sees it** |
| `ADMIN_USERNAME` | `kafka-admin` | Default admin user shown in Settings |

Important notes:

- **The browser calls the backend directly.** `PRODUCER_URL` and `CONSUMER_URL` must be addresses reachable from the
  browser (the published host ports), not Docker service names such as `kafka-producer-service`.
- **Runtime configuration, no rebuild.** On start, `docker/40-runtime-config.sh` writes these variables to `/config.js`,
  which the app reads. Change them and run `docker compose up -d` again.
- **No password is baked into the image.** Enter the admin password on the Settings page.
- The container has a health check on `/healthz` (`docker ps` shows `healthy`).
- Running the dev server (5173) and the container (4173) together is fine. Both origins are allowed by the backend.
- To deploy behind another host name, for example `https://kafka-ui.example.com`, set on the **backend**
  `CORS_ALLOWED_ORIGINS=http://localhost:4173,https://kafka-ui.example.com` and recreate the services.

Ports in use across the stack: 3000 Grafana, 4173 this UI (Docker), 5173 this UI (dev), 5432 PostgreSQL,
8081 producer, 8082 consumer, 8085 Kafka UI, 9090 Prometheus, 9092 Kafka, 9308 kafka-exporter.

## Configuration

Value precedence: **saved on the Settings page** > **Docker `/config.js`** > **`.env` at build time** > built-in default.

### Settings page

- **Producer / Consumer URL**: default `http://localhost:8081` / `http://localhost:8082`.
- **Admin username and password**: HTTP Basic credentials of the producer's `/api/kafka/**` API and of the consumer's
  listener control (`POST /api/consumer/**`). Backend variables `KAFKA_ADMIN_USERNAME` / `KAFKA_ADMIN_PASSWORD`,
  default `kafka-admin` / `admin`.
- **Test** buttons check health and, for the producer, the credentials.
- The password is kept in `sessionStorage` (cleared when the browser session ends). Tick "Remember the password" to use
  `localStorage` instead.

### `.env` (local development)

Copy `.env.example` to `.env`:

| Variable | Default | Meaning |
|----------|---------|---------|
| `VITE_PRODUCER_URL` | `http://localhost:8081` | Producer base URL |
| `VITE_CONSUMER_URL` | `http://localhost:8082` | Consumer base URL |
| `VITE_ADMIN_USERNAME` | `kafka-admin` | Default admin user |
| `VITE_ADMIN_PASSWORD` | empty | Default admin password (do not commit real values) |
| `VITE_REQUEST_TIMEOUT_MS` | `15000` | Per-request timeout |

`VITE_*` values are embedded in the JavaScript bundle. Never put production secrets in them.

### Backend settings that affect the UI

| Setting | Effect |
|---------|--------|
| `CORS_ALLOWED_ORIGINS` | Browser origins allowed to call both services. Default `http://localhost:5173,http://localhost:4173` |
| `KAFKA_ADMIN_DELETE_ENABLED=true` | Required for delete topic, purge messages and delete group. Otherwise the UI shows "Operation disabled" |
| `KAFKA_ADMIN_USERNAME` / `KAFKA_ADMIN_PASSWORD` | Admin credentials. Now also read by the **consumer** to protect listener control |
| `KAFKA_BOOTSTRAP_TOPICS` | `true` (Compose default): the producer creates the three demo topics at start. Set `false` to create them yourself |

After pulling these backend changes, rebuild the services: `docker compose up --build -d`.

## Backend APIs used

Producer (`/api/kafka/**`, HTTP Basic): topics (list, create, details, partitions, delete), `PUT .../configs`,
`POST .../partitions`, `DELETE .../messages`, messages (publish, bulk, inspect), consumer groups (list, details, lag,
`POST .../offsets/reset`, delete), `GET /api/kafka/cluster`, `GET /api/kafka/cluster/brokers/{id}/configs`,
`POST /api/orders`, `POST .../offsets/reset/preview`, `POST .../offsets/skip`, `GET /api/kafka/config`.

Consumer: `GET /api/events`, `/search`, `/status/{status}`, `/correlation/{id}`, `/timeline`, `/topics`, `/consumer-stats`,
`/{eventId}`, `/failed/summary`, `/export`, `POST /api/events/{eventId}/replay` and `/failed/replay` (HTTP Basic), `GET /api/orders`, `/summary`, `/export`, `GET /api/consumer/config`, `GET /api/consumer/listeners`, `POST /api/consumer/listeners/{id}/pause|resume|stop|start`
(HTTP Basic).

Both: `GET /actuator/health`. See the backend README (section "REST API") for request and response examples.

## Testing

### Automated checks

```powershell
npm run typecheck     # TypeScript strict check
npm run build         # type check + production bundle (must finish without errors)
docker compose build  # the container image builds
```

The project has no unit test framework yet. Behavior is verified with the manual plan below.

### Backend smoke test (before testing the UI)

```powershell
curl.exe -s -o NUL -w "producer health %{http_code}`n" http://localhost:8081/actuator/health
curl.exe -s -o NUL -w "consumer health %{http_code}`n" http://localhost:8082/actuator/health
curl.exe -s -u kafka-admin:admin http://localhost:8081/api/kafka/topics        # demo_events, _retry, _dlt
curl.exe -s -i -H "Origin: http://localhost:5173" http://localhost:8082/api/events/topics | Select-String Access-Control-Allow-Origin
```

All statuses should be 200, three demo topics should be listed, and the CORS header should echo your UI origin. If a
call fails, see [Troubleshooting](#troubleshooting).

### Manual test plan

Start from a clean stack for repeatable results: `docker compose down -v` then `docker compose up -d --build` in the
backend folder (this deletes all Kafka and database data). Then open the UI and run the cases in order.

| # | Page | Action | Expected result |
|---|------|--------|-----------------|
| 1 | Settings | **Test** producer and consumer | Both report UP. Producer adds "Admin credentials accepted" |
| 2 | Settings | Wrong password, **Test** producer | "Authentication failed". Restore the password and save |
| 3 | Dashboard | Open | Both services UP, cluster "healthy", 1 broker |
| 4 | Topics | Open | `demo_events`, `demo_events_retry`, `demo_events_dlt` with 3 partitions |
| 5 | Topics | Create `ui_test` (2 partitions) | Success toast, topic listed. Creating it again shows a "Topic already exists" error |
| 6 | Topics | `ui_test` â†’ Details â†’ set `retention.ms` to `86400000`, Save | Toast, the new value shows in Configuration. Clear the field and save to restore the default |
| 7 | Topics | `ui_test` â†’ Add partitions â†’ 4 | Details show 4 partitions. Entering 3 gives an error |
| 8 | Topics | Purge or Delete `ui_test` | "Operation disabled" (403) while `KAFKA_ADMIN_DELETE_ENABLED=false` |
| 9 | Publish | Single, **Sample**, SYNC, key `CUST-1001` | PUBLISHED with partition and offset. Repeat: same partition, next offset |
| 10 | Publish | Invalid JSON in the payload | "Invalid JSON" under the field, nothing is sent |
| 11 | Publish | Bulk, generate 20 | succeeded 20, failed 0, bars across partitions |
| 12 | Publish | Order scenario, Normal order | Order created. It appears on Orders and Stored Events as PROCESSED |
| 13 | Publish | Order scenario, **Always fails** | Order accepted. Within about 20 s it shows as FAILED on Stored Events with the error |
| 14 | Publish | Order scenario, **Flaky** | Eventually PROCESSED (it succeeds on the retry topic) |
| 15 | Publish | Same `orderId` twice (Single, `ORDER_CREATED`) | Second event ends FAILED: duplicate order ID |
| 16 | Stored Events | Failed tab, open a row | Error message and payload. **Request flow** shows the related events |
| 17 | Stored Events | Filters: event type, text `CUST-1001`, time range | List narrows. Badge shows the filter count. **Clear filters** resets |
| 18 | Orders | Open, filter by `CUST-1001` | Totals match the processed orders. Only that customer is listed |
| 19 | Message Inspector | `demo_events`, limit 10 | Latest messages, expandable JSON with headers |
| 20 | Consumer Groups | Open `demo-events-consumer-group` | STABLE, 3 partitions assigned, lag 0 |
| 21 | Listeners | **Pause** `events-single-listener`, publish 5 messages | Events do not increase. Consumer Groups lag grows to 5 |
| 22 | Listeners | **Resume** | Lag returns to 0, Stored Events gains 5 |
| 23 | Consumer Groups | Reset offsets while the group is STABLE | Warning "Group is STABLE", button disabled |
| 24 | Listeners | **Stop**, wait about 10 s | Group becomes EMPTY on Consumer Groups |
| 25 | Consumer Groups | Reset offsets, Earliest, confirm | New offsets listed (previous â†’ new) |
| 26 | Listeners | **Start** | Running and not paused. Events are replayed, duplicates ignored, lag back to 0 |
| 27 | Cluster | Open, **Configuration** on broker 1 | Settings list with sources. Sensitive values show `hidden` |
| 28 | Header | Appearance menu: Light, Dark, Auto, accents | Whole UI re-themes immediately, choice survives a reload |
| 30 | Stored Events | Open the **Failed** tab | Card "Why events fail" lists the causes with counts. **Open example** opens an event |
| 31 | Stored Events | Publish the same `orderId` twice, wait about 20 s, open the failed event, remove the first order from the database (or use a new `FAIL-*` free product), press **Replay** | Toast "Event sent for processing again". A `FAIL-*` product fails again and keeps the latest error. A fixed cause turns the row into PROCESSED |
| 32 | Stored Events | **Replay failed events**, limit 5 | Toast with the number replayed. Wrong password gives "Authentication failed" |
| 33 | Stored Events | Replay a PROCESSED event through the API (`POST /api/events/{id}/replay`) | 409 "Only FAILED events can be replayed" (the UI shows no Replay button for it) |
| 34 | Stored Events | **CSV** with a filter active | File downloads and contains only the filtered events |
| 35 | Orders | **CSV** and **JSON** | Files download. With a customer filter only that customer |
| 36 | Consumer Groups | Open a group, **Preview** an Earliest reset | Shows previous â†’ new offsets and "can be applied now" only when the group is EMPTY. Nothing changes |
| 37 | Consumer Groups | Stop the listener, **Skip a message** on a partition with lag | Offset moves forward by one. With no lag: "Nothing to skip" |
| 38 | Settings | Open | Both configuration cards show values. Producer card shows delete enabled/disabled |
| 29 | Any | Narrow the window below 900 px | Sidebar becomes a drawer opened from the header |

### Failure and recovery tests

| Action | Expected result |
|--------|-----------------|
| `docker stop kafka-consumer-service` | Within about 10 s a banner "Consumer Service is not responding". Orders and Stored Events show the error with **Try again**. Producer pages keep working |
| `docker start kafka-consumer-service` | Banner disappears by itself. Pages recover on refresh or retry |
| `docker stop kafka-producer-service` | Banner for the producer. Topics, Publish, Groups and Cluster show "not responding" |
| `docker stop kafka` | Topic, publish, group and cluster calls show "cannot reach Kafka" (502/503) or time out. The header status may turn DEGRADED depending on the service health checks |
| Wrong service URL in Settings | "Cannot connect to ... Make sure the service is running ... CORS ..." |
| Use the UI from an origin not in `CORS_ALLOWED_ORIGINS` | Requests fail with the same connection message. Add the origin on the backend |

### Checking Grafana while you test

Open http://localhost:3000 (admin / admin), folder **Kafka Demo**, range "Last 30 minutes", refresh 10 s.

| UI action | What to look for |
|-----------|------------------|
| Publish (cases 9-14) | Producer dashboard: Successful publishes and Publish rate rise |
| Normal and bulk orders | Consumer dashboard: Messages consumed and Processed rise |
| `FAIL-*` order (case 13) | Consumer failures and Retry count rise, then Dead-letter messages |
| Pause listener (case 21) | Lag panel grows. After Resume it falls to 0 |
| Stop listener (case 24) | Consumer metrics flatten. Group members drop to 0 |

Use the variables at the top of each dashboard to narrow what you see: **Topic**, **Consumer group** and **Partition**
on Kafka Overview, **Topic** and **Publish endpoint** on the producer dashboard, and **Topic**, **Consumer group** and
**Retry stage** on the consumer dashboard. Examples: pick `demo_events` and one consumer group to watch only that lag,
or pick `no_such_topic` on the producer dashboard to see only the failed publishes. The *Kafka dashboards* menu keeps your
selection when you switch dashboards. The producer dashboard also has a *Failed in consumer* panel: messages that were
published fine but ended in the dead-letter topic are not "Publishing errors". See the backend README, section
"Grafana", for every panel.

Notes: consumer counters are in memory and reset when the consumer restarts. One failing message produces several
failure counts because it is attempted up to six times (three in place, three on the retry topic).

### Reset after testing

```powershell
cd ..\spring-boot-kafka-control-center-service
docker compose down -v          # removes containers and ALL data volumes
docker compose up -d --build    # topics are created again automatically
```
## Troubleshooting

| Symptom | Likely cause and fix |
|---------|----------------------|
| Banner "Producer Service is not responding" | Service not running, wrong URL, or CORS. Check `docker compose ps`, the Settings URL and `CORS_ALLOWED_ORIGINS` |
| "Authentication failed" | Wrong admin credentials. Update them on Settings |
| "Admin operations are disabled" on Listeners | Consumer has no `KAFKA_ADMIN_USERNAME/PASSWORD`. Rebuild the backend with the current `docker-compose.yml` |
| "Producer Service cannot reach Kafka" (502/503) | Kafka down or topic missing. Check `docker compose logs kafka` |
| Reset offsets says the group is not EMPTY | Stop the listener on the Listeners page first |
| UI in Docker shows "not responding" for the backend | `PRODUCER_URL`/`CONSUMER_URL` must be browser-reachable (use `localhost:8081`, not a service name) |
| Port 4173 or 5173 already in use | Stop the other process, or change the port and add the new origin to `CORS_ALLOWED_ORIGINS` |
| An order shows FAILED with "duplicate key value ... ux_orders_order_id" | The same orderId was published before. Order IDs must be unique. Use **Sample** for a fresh one |
| A published message never appears on Stored Events | The listener may be stopped or paused (Listeners page), or you published to a topic the consumer does not read |
| Delete or purge returns "Operation disabled" | Set `KAFKA_ADMIN_DELETE_ENABLED=true` on the producer |
| Browser still shows old settings after a Docker change | Hard refresh. `config.js` is sent with `no-store`, but a saved Settings value overrides it |

## Project structure

```
Dockerfile, nginx.conf, docker-compose.yml, docker/40-runtime-config.sh   container build and runtime config
public/config.js                                                          runtime config placeholder
src/
  api/        http client (timeouts, error mapping), typed endpoints, DTO types
  hooks/      useQuery (cancellation, polling)
  settings/   settings context and storage
  status/     service health polling
  theme/      light/dark/auto theme and accent colors
  components/ layout, header, footer, banner, shared UI, TopicManage, GroupManage, TimelineChart
  config/     backend project reference (name, folder, modules)
  pages/      Dashboard, Cluster, Topics, Publish, Messages, Groups, Events, Orders, Listeners, Settings
```
