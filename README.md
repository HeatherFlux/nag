# NAG

NAG is an open system that pesters you with escalating notifications until a sensor (for example a weight-sensing "puck" under your pill box) proves you actually did the thing. A backend runs the escalation engine and delivers notifications over pluggable channels; a bare-bones mobile app, a TypeScript SDK and an optional MCP server let you and AI agents create and resolve nags, and ESP32 firmware reports sensor events.

Start with [ARCHITECTURE.md](ARCHITECTURE.md); status is in [SUMMARY.md](SUMMARY.md) and choices made are in [DECISIONS.md](DECISIONS.md). `scripts/demo.sh` runs the loop without hardware using a simulated puck (clone the parts next to each other as `nag-backend/` etc.).

## Parts
- [nag-backend](https://github.com/HeatherFlux/nag-backend) – API, escalation engine, channels
- [nag-app](https://github.com/HeatherFlux/nag-app) – Expo app
- [nag-sdk](https://github.com/HeatherFlux/nag-sdk) – TypeScript client
- [nag-mcp](https://github.com/HeatherFlux/nag-mcp) – MCP server
- [nag-firmware](https://github.com/HeatherFlux/nag-firmware) – ESP32-C6 puck firmware (untested on hardware)

License: not yet chosen.
