# SUMMARY

## What was built
Five standalone git repos (each with README, `.gitignore`, `.env.example` where relevant; no license chosen) plus top-level docs and demo scripts.

| Part | State |
| --- | --- |
| `nag-backend` | Complete: accounts/API keys, items, devices, schedules, proof events, nag sessions, channels (push + webhook), SSE + signed webhook subscriptions, escalation engine, OpenAPI 3.1 (`openapi.json`, test-enforced), Dockerfile + compose. |
| `nag-sdk` | Complete: typed client, SSE subscribe/stream, webhook-channel helper (`nag-sdk/node`: `serveChannel`, `serveEvents`, `verifySignature`), 4 examples, README. |
| `nag-mcp` | Complete & tiny: 5 tools (`list_devices`, `list_items`, `list_schedules`, `list_open_nags`, `report_proof`). Delete the folder and nothing else changes. |
| `nag-app` | Written and type-checked: sign in, BLE Wi-Fi provisioning, add device, rename / set item / schedules / remove, push registration. Nothing else. |
| `nag-firmware` | Written, **never compiled for the chip**: BLE provisioning, HX711 reading, lift/set-down detection, event upload with queue. |
| top level | `ARCHITECTURE.md`, `DECISIONS.md`, `scripts/demo.sh` + `simulate-puck.ts`. |

## Tested (all run in this environment)
* `nag-backend`: 31 tests pass (`pnpm test`) – DST math, interval shrink + floor, nag→proof stop, lead-window proof, late proof, backlog upload, lifted-not-returned, same-weight-when-lighter-required, offline device, external proof refusal, overlapping schedules, restart mid-session, failing channel, auth/isolation, validation, signed webhooks, push payload, event subscriptions, OpenAPI freshness/coverage. `tsc` clean, `pnpm build` works.
* `nag-sdk`: 7 tests (mock fetch, SSE parser, signatures, receiver); also smoke-tested against the real running backend (register, create, subscribe, proof, device token).
* `nag-mcp`: 3 tests through an in-memory MCP client/server pair.
* `nag-app`: 3 unit tests (provisioning payload/status); `tsc` clean.
* `nag-firmware`: lift detector host test with g++ passes.
* **End-to-end demo** (`scripts/demo.sh`): real backend + simulated puck + webhook receiver: escalating notifications, same-weight set-down rejected, lighter set-down stops nagging. Passed.

## Not tested / unverified
* Firmware: not compiled (no PlatformIO/ESP-IDF), never on hardware; BLE, Wi-Fi, HX711 code and thresholds are unverified. Calibration flow untried.
* App: never run on a phone/simulator; BLE provisioning, push registration and screens are unexercised. No UI tests.
* Real push delivery (Expo → APNs/FCM) never exercised; only the request shape is tested against a fake.
* Docker image not built (no Docker here).
* Phone-app ↔ firmware BLE protocol agree on paper (shared constants), untested together.
* Load/long-run behaviour, multi-process deployment (engine assumes one backend instance).

## Known gaps / risks
No login rate-limit or password reset; channel/webhook URLs not SSRF-filtered; SSE has no replay; BLE provisioning has no proof-of-possession; firmware HTTPS skips cert verification; `last_reason` on a session only refreshes when a notification is sent.

## Next steps for the owner
1. **Choose a license** and add it to each repo (all READMEs say it's pending).
2. **Create GitHub repos** and push each folder (none exist yet; no PR was opened). For each part: `cd nag-x && git remote add origin <url> && git push -u origin HEAD:main`. The top-level docs repo in `/workspace/17` is on branch `task/17-goal-build-the-full-software-stack`.
3. **Publish `nag-sdk`** (set the package name/scope, `pnpm publish`), then change `nag-mcp`'s dependency from `file:../nag-sdk` to the version.
4. **Deploy the backend**: `cd nag-backend && cp .env.example .env && docker compose up -d --build`; put TLS in front; after creating your account set `NAG_ALLOW_REGISTRATION=false`. Back up the `nag-data` volume.
5. **Push credentials (you must create these)**:
   * Expo account → `eas init` in `nag-app`, put the project id in `app.json` (`extra.eas.projectId`); set your own bundle id / package name (currently `com.example.nag`).
   * **Apple**: Apple Developer Program membership, an App ID with Push Notifications, an APNs auth key (.p8); `eas credentials` uploads it.
   * **Google**: a Firebase project, `google-services.json` for the Android app, and an FCM service-account key uploaded via `eas credentials`.
   * Optional `EXPO_ACCESS_TOKEN` in the backend `.env` if you enable enhanced push security.
6. **App**: `pnpm exec expo prebuild`, then run a development build on a physical phone (BLE needs real hardware).
7. **Firmware**: install PlatformIO, `pio run -e esp32-c6`, fix any compile errors, wire the HX711 (pins in `config.h`), run `tare` / `cal <grams>` over serial, then provision from the app. Tune `LiftDetectorConfig` for your items.
8. **SMS (optional)**: run your own bridge (Twilio, modem, Home Assistant) and register it as a `webhook` channel – see `nag-backend/docs/CHANNELS.md`.
9. **Decide whether to keep `nag-mcp`.** Delete the folder if not.
