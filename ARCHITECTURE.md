# NAG architecture

NAG pesters a person with escalating notifications until a sensor (or any software) **proves** they did a thing.

```
 ┌──────────┐  BLE (once)   ┌──────────┐
 │ nag-app  │──Wi-Fi creds─▶│  puck    │   nag-firmware (ESP32-C6 + HX711)
 │ (Expo)   │  + token      │          │
 └────┬─────┘               └────┬─────┘
      │ HTTPS (account token)    │ HTTP(S) POST /v1/device/events (device token)
      ▼                          ▼
 ┌─────────────────────────────────────────────┐   proof from anywhere   ┌──────────────┐
 │ nag-backend  API · escalation engine · DB   │◀── POST /v1/proof ──────│ Home Assistant│
 │              channels · events              │                          │ website, AI…  │
 └───┬───────────┬───────────────┬─────────────┘                          └──────────────┘
     │push       │webhook        │events (SSE / signed webhooks)
     ▼           ▼               ▼
  Expo → APNs/FCM  your SMS/Discord/HA bridge   integrations
        ▲
        └── nag-sdk (typed client) ◀── nag-mcp (optional, AI agents)
```

| Part | Role | Depends on |
| --- | --- | --- |
| `nag-backend` | The product: HTTP API (`openapi.json`), escalation engine, channels, event stream. SQLite. | – |
| `nag-sdk` | Typed TS client + helpers for webhooks/channels. | HTTP API only |
| `nag-mcp` | MCP server exposing 5 tools. **Droppable** – nothing depends on it. | `nag-sdk` |
| `nag-app` | Minimal phone app: sign in, provision, manage, push. | HTTP API only (own tiny client) |
| `nag-firmware` | Puck firmware. | HTTP API + BLE protocol below |

The API is the only coupling point. The five folders are independent git repositories.

## Concepts

* **Account** – owner. Bearer tokens (login tokens and named API keys).
* **Item** – the thing the person cares about (pills, toothbrush…).
* **Device (puck)** – a sensor attached to one item, with its own token.
* **Schedule** – local times/days/time zone for an item, proof requirements, escalation timing.
* **Proof event** – recorded fact: `lifted`, `set_down`, `weight` (from a puck) or `proof` (from anything).
* **Nag session** – one occurrence of a schedule that has not been proven yet (`open` → `resolved` | `expired`).
* **Channel** – where notifications go. **Subscription** – where *events* go.

## Device protocol

### 1. Provisioning (BLE GATT, app → puck)
No captive portal and no joining the puck's own Wi-Fi. The puck advertises as `NAG-XXXX` with service UUID
`4e414700-0000-4000-8000-00805f9b34fb` while it has no working Wi-Fi (or BOOT is held 3 s at power-up).

| Characteristic | UUID suffix | Props | Value |
| --- | --- | --- | --- |
| INFO | `…4701…` | read | `{"fw":"0.1.0","id":"<mac>"}` |
| PROVISION | `…4702…` | write | `{"ssid","password","server","token"}` (UTF-8 JSON, ≤ 512 B) |
| STATUS | `…4703…` | read, notify | `idle` · `connecting` · `connected` · `failed:<reason>` |

Flow: app `POST /v1/devices` (gets the token once) → scans for the service → connects → writes PROVISION → subscribes to STATUS →
puck joins Wi-Fi, stores credentials in NVS, notifies `connected`, reboots into normal mode. On `failed:*` the app deletes the
just-created device and lets the user retry. `server` must be reachable from the home network.

### 2. Events (HTTP, puck → backend)
`POST {server}/v1/device/events`, `Authorization: Bearer <device token>`:
```json
{ "events": [ { "type": "lifted",   "weight_g": 120.4 },
              { "type": "set_down", "weight_g": 119.8, "occurred_at": "2026-06-01T08:03:11Z" },
              { "type": "weight",   "weight_g": 119.8 } ] }
```
* `lifted` carries the weight *before* the lift; `set_down` the settled weight *after*. "Lighter" = difference ≥ `min_weight_decrease_g`.
* `occurred_at` optional (puck clock via SNTP); lets an offline puck upload a backlog (up to 100 per request). Future times are clamped to now.
* `weight` is a ~60 s heartbeat; it also marks the puck online. Near-duplicate readings (< 2 g apart) are not stored.
* Response `202 {accepted, server_time, resolved_sessions}`. `401` means the token was rotated/removed.

## Escalation (summary; details in `nag-backend/README.md`)
Due time → session opens → first notification at `due + grace_s` → gap after notification *n* =
`max(min_interval_s, initial_interval_s × factor^(n−1))` → stops the instant proof satisfies the schedule, or expires at `max_duration_s`.
Proof = third-party `proof` event, or a completed lift→set-down cycle (optionally lighter by X g).

## Events for integrations
`nag.started`, `nag.escalated`, `nag.resolved`, `nag.expired`, `proof.received`, `device.offline`.
Delivered via SSE (`GET /v1/events/stream`) or signed webhooks (`/v1/webhook-subscriptions`, `X-Nag-Signature: sha256=hex(hmac(secret, body))`).
```json
{ "id":"evt_…", "type":"nag.escalated", "created_at":"…", "account_id":"acc_…",
  "data": { "session_id":"nag_…", "schedule_id":"sch_…", "item_id":"item_…", "status":"open", "level":3, "reason":"no_proof", "notify_count":3 } }
```

## Notification channel interface
Defined in `nag-backend/src/channels.ts`; guide in `nag-backend/docs/CHANNELS.md`.
```ts
interface NotificationChannel {
  type: string;                                   // "push", "webhook", "discord", …
  validateConfig(config: unknown): Record<string, unknown>;   // throw => 400 invalid_channel_config
  send(n: NagNotification, config: Record<string, unknown>, ctx: { fetch; log }): Promise<void>;  // throw => failed delivery, escalation continues
}
interface NagNotification {
  session_id, schedule_id, schedule_name, item_id, item_name, due_at,
  level: number,           // 1 = first notification
  next_in_s: number,       // gap until the next one
  reason: 'no_proof' | 'not_returned' | 'weight_unchanged' | 'device_offline',
  title: string, message: string, also: string[]   // other schedules merged into this notification
}
```
Built in: `push` (Expo push service → APNs/FCM; config `{expo_push_token}`) and `webhook` (config `{url, secret?, headers?}`, body
`{"type":"nag.notification","notification":{…}}`, optional HMAC signature). **SMS is deliberately not bundled**: bring your own through
`webhook` (e.g. to a Twilio/Home Assistant bridge) or a custom channel.
