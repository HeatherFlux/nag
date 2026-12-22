// End-to-end demo of the nag loop against a running backend with a simulated puck.
// Started by scripts/demo.sh (which launches the backend). Needs Node >= 24.
import { createServer } from 'node:http';
import { Puck } from './simulate-puck.ts';

const SERVER = process.env.NAG_URL ?? 'http://localhost:8787';
const t0 = Date.now();
const log = (m: string) => console.log(`[${((Date.now() - t0) / 1000).toFixed(0).padStart(3)}s] ${m}`);
const api = async (method: string, path: string, token?: string, body?: unknown) => {
  const r = await fetch(SERVER + path, { method, headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const j: any = r.status === 204 ? null : await r.json();
  if (!r.ok) throw new Error(`${method} ${path} -> ${r.status} ${JSON.stringify(j)}`);
  return j;
};
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// a "bring your own delivery" receiver: this is where an SMS bridge would live
const received: any[] = [];
const hook = createServer((req, res) => {
  let b = ''; req.on('data', (c) => (b += c)); req.on('end', () => {
    const n = JSON.parse(b).notification; received.push(n);
    log(`📣 NOTIFICATION #${n.level}: ${n.message} (next in ${n.next_in_s}s)`); res.end('ok');
  });
});
await new Promise<void>((r) => hook.listen(0, '127.0.0.1', () => r()));
const hookUrl = `http://127.0.0.1:${(hook.address() as any).port}/`;

const { token } = await api('POST', '/v1/accounts', undefined, { email: `demo-${Date.now()}@example.com`, password: 'demo-password' });
await api('POST', '/v1/channels', token, { type: 'webhook', name: 'demo receiver', config: { url: hookUrl } });
const item = await api('POST', '/v1/items', token, { name: 'Blood pressure pills', kind: 'pills' });
const dev = await api('POST', '/v1/devices', token, { name: 'Demo puck', item_id: item.id });
const puck = new Puck(SERVER, dev.token, 30);
await puck.heartbeat();

// due at the start of next-next minute so the demo is deterministic (<= 2 min)
const due = new Date(Math.ceil((Date.now() + 5000) / 60000) * 60000);
const hhmm = `${String(due.getUTCHours()).padStart(2, '0')}:${String(due.getUTCMinutes()).padStart(2, '0')}`;
await api('POST', '/v1/schedules', token, {
  item_id: item.id, name: 'Demo dose', times: [hhmm], timezone: 'UTC', min_weight_decrease_g: 0.3, lead_minutes: 0,
  escalation: { grace_s: 0, initial_interval_s: 20, factor: 0.6, min_interval_s: 10, max_duration_s: 600 },
});
log(`schedule due at ${hhmm} UTC (in ~${Math.round((due.getTime() - Date.now()) / 1000)}s); pills must come back ≥0.3 g lighter`);

const nags = async () => (await api('GET', '/v1/nag-sessions?status=open', token)).data;
while ((await nags()).length === 0) { await puck.heartbeat(); await sleep(1000); }
log('nag session opened');
while (received.length < 3) { await puck.heartbeat(); await sleep(1000); }

log('puck: lifted…'); await puck.lift(); await sleep(2000);
log('puck: set down at the SAME weight (no pill taken) -> should keep nagging');
await puck.setDown(30); await sleep(1500);
log(`open sessions: ${(await nags()).length}, reason: ${(await nags())[0]?.reason}`);
const before = received.length;
while (received.length === before) { await puck.heartbeat(); await sleep(1000); }

log('puck: take a pill (lifted, set down 0.5 g lighter)…');
const r = await puck.takePill(0.5);
log(`resolved sessions: ${r.resolved_sessions.join(', ')}`);
const n = received.length; await sleep(25000);
log(received.length === n ? '✅ no more notifications after proof' : '❌ nagging continued');
log(`open sessions: ${(await nags()).length}`);
hook.close();
process.exit(received.length === n ? 0 : 1);
