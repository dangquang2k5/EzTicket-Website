import { execFile } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { cpus, totalmem } from 'node:os';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { promisify } from 'node:util';
import { catalogFrom, listPath, plan, smoke } from './scenarios.js';
import { parseSample, summarize, writeReports } from './report.js';

const exec = promisify(execFile);
const root = import.meta.dirname;
const image = 'grafana/k6:2.4.0';
const id = randomBytes(6).toString('hex');
const project = 'ezticket-k6-' + id;
const client = project + '-client';
const startedAt = new Date().toISOString();
const output = join(root, 'reports', startedAt.slice(0, 19).replaceAll(':', '-') + '-' + id);
const stop = new AbortController();
const { signal } = stop;

async function docker(args, options = {}) {
  const { stdout } = await exec('docker', args, {
    cwd: root, windowsHide: true, timeout: 30_000, maxBuffer: 4 * 1024 * 1024, signal, ...options,
  });
  return stdout.trim();
}

// -p isolates all containers, volumes and networks from both the website and Postman.
function compose(args, options) {
  return docker(['compose', '-p', project, '-f', '../postman/compose.yaml', ...args], {
    env: { ...process.env, EZTICKET_LAB_PORT: '' }, ...options,
  });
}

async function waitForEvents() {
  const binding = await compose(['port', 'api', '8080']);
  if (!/^127\.0\.0\.1:\d+$/.test(binding) || /:(8080|18080)$/.test(binding)) {
    throw new Error('Docker chưa cấp cổng riêng cho lab k6.');
  }
  const deadline = Date.now() + 120_000;
  while (Date.now() < deadline) {
    try {
      const response = await fetch('http://' + binding + listPath, {
        redirect: 'error', signal: AbortSignal.any([signal, AbortSignal.timeout(3000)]),
      });
      if (response.status === 200) {
        const catalog = catalogFrom(await response.json());
        if (catalog) return catalog;
      }
    } catch {
      signal.throwIfAborted();
      // Spring Boot may still be starting or Flyway may still be migrating.
    }
    await sleep(1500, undefined, { signal });
  }
  throw new Error('Sau 120 giây vẫn chưa đọc được đủ 5 sự kiện mẫu cùng các suất và hạng vé.');
}

function monitor(containers) {
  const samples = [];
  let pending;
  function poll() {
    if (pending) return;
    pending = docker(['stats', '--no-stream', '--format', '{{.Name}}|{{.CPUPerc}}|{{.MemUsage}}',
      ...Object.keys(containers)], { timeout: 8000 })
      .then(text => samples.push(...parseSample(text, containers, new Date().toISOString())))
      .catch(() => { if (!signal.aborted) console.warn('Bỏ qua một mẫu docker stats không đọc được.'); })
      .finally(() => { pending = undefined; });
  }
  poll();
  const timer = setInterval(poll, 4000);
  return async () => {
    clearInterval(timer);
    await pending;
    return samples;
  };
}

async function measure(stage, catalog, containers) {
  console.log('Đang chạy ' + stage.name + ' · ' + stage.vus + ' VU · ' + stage.seconds + ' giây');
  const finishMonitor = monitor(containers);
  let raw;
  let samples;
  let code = 0;
  try {
    raw = await docker(['run', '--rm', '--name', client, '--network', project + '_default',
      '--mount', 'type=bind,source=' + root + ',target=/scripts,readonly',
      '-e', 'STAGE=' + stage.name, '-e', 'CATALOG=' + JSON.stringify(catalog),
      image, 'run', '--quiet', '--no-usage-report', '/scripts/load-public.js'],
    { timeout: (stage.seconds + 60) * 1000 });
  } catch (error) {
    // Exit 99 is a k6 threshold failure. Preserve its native summary before stopping.
    if (error.code !== 99 || !error.stdout) {
      if (signal.aborted || error.killed) {
        await docker(['rm', '-f', client], { signal: undefined }).catch(() => {});
      }
      throw error;
    }
    code = error.code;
    raw = error.stdout;
  } finally {
    samples = await finishMonitor();
  }
  writeFileSync(join(output, stage.name + '.json'), raw);
  return summarize(stage, JSON.parse(raw), samples, code);
}

async function main() {
  const args = process.argv.slice(2);
  if (args.length > 1 || (args.length === 1 && args[0] !== '--smoke')) {
    throw new Error('Cách chạy từ thư mục gốc của dự án là node tests/k6/run.js [--smoke]');
  }
  const stages = args.length ? [smoke] : plan;
  const [cpuCount, bytes, dockerVersion] = (await docker(['info', '--format',
    '{{.NCPU}} {{.MemTotal}} {{.ServerVersion}}'])).split(' ');
  const k6 = await docker(['run', '--rm', '--network', 'none', image, 'version'], { timeout: 180_000 });
  const report = {
    project, startedAt, image, k6, dockerVersion, cpu: cpus()[0]?.model, hostBytes: totalmem(),
    dockerCpus: Number(cpuCount), dockerBytes: Number(bytes), stages, results: [],
  };
  mkdirSync(output, { recursive: true });
  console.log('Tạo lab Docker riêng ' + project + '\nBáo cáo tại ' + output);
  try {
    await compose(['up', '-d', '--build'], { timeout: 600_000 });
    report.catalog = await waitForEvents();
    console.log('Đã nạp ' + report.catalog.length + ' sự kiện. Chỉ gọi GET trên mạng của lab.');
    const names = await compose(['ps', '--format', '{{.Name}}|{{.Service}}', 'api', 'db', 'redis']);
    const containers = Object.fromEntries(names.split(/\r?\n/).map(line => line.split('|')));
    if (!['api', 'db', 'redis'].every(s => Object.values(containers).includes(s))) {
      throw new Error('Không xác định được container backend, PostgreSQL và Redis của lab.');
    }
    for (const stage of stages) {
      const row = await measure(stage, report.catalog, containers);
      report.results.push(row);
      writeReports(output, report);
      console.log([row.passed ? 'ĐẠT' : 'KHÔNG ĐẠT', row.requests + ' yêu cầu',
        row.rps.toFixed(2) + ' req/s', 'p95 ' + row.p95.toFixed(2) + ' ms',
        'lỗi HTTP ' + (row.failureRate * 100).toFixed(2) + '%'].join(' · '));
      if (!row.passed) throw new Error('Dừng tại ' + stage.name + '. Xem index.html trong thư mục báo cáo.');
    }
  } finally {
    console.log('Dọn lab ' + project);
    await compose(['down', '--volumes', '--rmi', 'local'], { signal: undefined, timeout: 120_000 });
  }
  console.log('Hoàn tất. Mở ' + join(output, 'index.html'));
}

for (const event of ['SIGINT', 'SIGTERM']) process.once(event, () => stop.abort());
main().catch(error => {
  console.error(signal.aborted ? 'Đã dừng theo yêu cầu.' : error.message);
  process.exitCode = 1;
});
