import { monitorEventLoopDelay } from 'node:perf_hooks';
const loop = monitorEventLoopDelay({ resolution: 10 }); loop.enable();
const counters = new Map<string, number>();
export const metrics = {
  inc(name: string, n = 1) { counters.set(name, (counters.get(name) ?? 0) + n); },
  render(gauges: Record<string, number>) {
    const all = { ...gauges, uptime_seconds: process.uptime(), memory_rss_bytes: process.memoryUsage().rss, event_loop_p99_ms: loop.percentile(99) / 1e6 };
    const out = Object.entries(all).map(([k, v]) => `# TYPE tl_${k} gauge\ntl_${k} ${v}`);
    for (const [k, v] of counters) out.push(`# TYPE tl_${k.replace(/\{.*/, '')} counter\ntl_${k} ${v}`);
    return `${out.join('\n')}\n`;
  },
};
