// Fake NAG puck. Runs on plain Node >= 24 (no install needed):
//   node scripts/simulate-puck.ts --server http://localhost:8787 --token ndt_xxx lift
// Commands: lift | set-down | weight | take-pill | heartbeat
//   --weight <g>   current/base weight (default 100)     --delta <g>  grams removed by take-pill (default 0.5)
// As a module: import { Puck } and drive it from code (scripts/demo.ts does).

export class Puck {
  server: string; token: string; weight: number;
  constructor(server: string, token: string, weight = 100) { this.server = server; this.token = token; this.weight = weight; }
  async send(type: 'lifted' | 'set_down' | 'weight', weight_g?: number) {
    const r = await fetch(`${this.server}/v1/device/events`, {
      method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${this.token}` },
      body: JSON.stringify({ events: [{ type, weight_g }] }),
    });
    const body: any = await r.json();
    if (!r.ok) throw new Error(`device event failed: ${r.status} ${JSON.stringify(body)}`);
    return body;
  }
  lift() { return this.send('lifted', this.weight); }
  setDown(weight = this.weight) { this.weight = weight; return this.send('set_down', weight); }
  heartbeat() { return this.send('weight', this.weight); }
  async takePill(delta = 0.5) { await this.lift(); return this.setDown(+(this.weight - delta).toFixed(2)); }
}

if (process.argv[1]?.endsWith('simulate-puck.ts')) {
  const args = process.argv.slice(2);
  const opt = (n: string, d?: string) => { const i = args.indexOf(`--${n}`); return i >= 0 ? args[i + 1] : d; };
  const cmd = args.filter((a, i) => !a.startsWith('--') && !args[i - 1]?.startsWith('--'))[0];
  const token = opt('token', process.env.NAG_DEVICE_TOKEN);
  if (!token || !cmd) { console.error('usage: simulate-puck.ts --token ndt_… [--server URL] [--weight g] [--delta g] <lift|set-down|weight|take-pill|heartbeat>'); process.exit(2); }
  const puck = new Puck(opt('server', process.env.NAG_URL ?? 'http://localhost:8787')!, token, Number(opt('weight', '100')));
  const res = await ({ lift: () => puck.lift(), 'set-down': () => puck.setDown(), weight: () => puck.heartbeat(), heartbeat: () => puck.heartbeat(), 'take-pill': () => puck.takePill(Number(opt('delta', '0.5'))) } as any)[cmd]?.();
  console.log(JSON.stringify(res));
}
