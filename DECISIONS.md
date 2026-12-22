# Decisions and assumptions

Each line is a choice made without asking (unattended run).

- No license chosen anywhere; every README says "license to be decided by the owner".
- Each of the five parts is its own git repo (own README, `.gitignore`, `.env.example`). The top-level folder is a separate small repo holding only docs and demo scripts; the five folders are git-ignored there.
- **No pull request was opened**: no NAG repository exists on GitHub and creating one (or pushing into an unrelated repo such as `sms-connector`) was not authorised. Everything is committed locally; push commands are in SUMMARY.md.
- Git identity is set per-repo (`nag-agent`), not globally.
- Backend: Node 24 + Fastify + zod + built-in `node:sqlite` (no native deps, one file DB). Chosen over Postgres for self-hosting simplicity.
- The route table (`src/routes.ts`) is the single source for validation, routing and `openapi.json`; a test fails if the checked-in spec is stale.
- Auth: email+password accounts, bearer tokens stored as SHA-256 hashes; API keys are just named tokens. Per-device tokens only work on `/v1/device/events`.
- Items are separate from devices (device → item), so proof from software with no puck (Home Assistant etc.) can target an item/schedule.
- Schedules store local `HH:MM` times + IANA zone + weekdays (no cron/RRULE) – simpler. Nonexistent DST times fire right after the gap; ambiguous times fire on the first occurrence.
- A third-party `proof` event satisfies a schedule by default (`accept_external_proof`, can be turned off per schedule). Proof counts from `lead_minutes` (default 60) before the due time.
- Proof evaluated per session over events from `due − lead` to `min(now, expiry + 1 h)`; expired sessions (< 24 h) can still be resolved as `late_proof`.
- Overlapping schedules on one item: separate sessions, but one merged notification per item per tick; one proof resolves all it satisfies.
- Restart behaviour: at most one catch-up notification, never a burst; fully missed occurrences are recorded as `expired` silently (no event).
- A puck that has never reported is treated as offline for nag wording.
- Weight heartbeats within 2 g of the previous weight reading are not stored (limits DB growth).
- Push = Expo push service (holds APNs/FCM creds) instead of talking to APNs/FCM directly; the single biggest simplification for the app.
- SMS not built; BYO via webhook channel or custom channel (per the brief).
- Event stream is in-process SSE with no replay; webhook subscriptions retry 3× then give up.
- App: Expo dev build (not Expo Go) because of BLE; own ~50-line API client rather than depending on `nag-sdk` (avoids Metro monorepo/symlink issues); `useState` navigation, no router.
- Provisioning transport = custom BLE GATT service (not Espressif's protocomm and not SoftAP), so the app needs no Wi-Fi switching. No proof-of-possession code in v1 (documented gap).
- Firmware: PlatformIO + Arduino-ESP32 3.x (pioarduino), NimBLE-Arduino, HX711 lib. Not compiled here (no toolchain). Lift detection is plain C++ and host-tested with g++.
- Firmware HTTPS skips certificate verification for now (marked TODO); plain LAN HTTP is the supported path.
- `nag-mcp` and `nag-app` reference `nag-sdk` / use their own client; `nag-mcp` uses `file:../nag-sdk` until the SDK is published.
- Demo scripts run TypeScript directly with Node 24 type stripping (no build step); demo schedule is due within ~1–2 min because schedules have minute granularity.
- Attempt 1 at hanging shell heredoc (`cat >` without a file body) was a typo of mine, not a design issue; no approach switch needed.
