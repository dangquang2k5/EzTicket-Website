const { execFileSync } = require('node:child_process');
const { randomBytes } = require('node:crypto');
const { mkdirSync, readFileSync, statSync } = require('node:fs');
const { join } = require('node:path');
const { setTimeout: sleep } = require('node:timers/promises');
const { promisify } = require('node:util');
const run = promisify(require('newman').run);
const collection = require('./EzTicket.postman_collection.json');
const template = require('./EzTicket_Lab.postman_environment.json');

const runId = 'n' + randomBytes(6).toString('hex');
const project = 'ezticket-newman-' + runId;
const reports = join(__dirname, 'reports', runId);
const sql = readFileSync(join(__dirname, 'rbac.sql'), 'utf8');

// Never use the manual Compose project, its published port or its volumes.
function compose(args, options = {}) {
  return execFileSync('docker', ['compose', '-p', project, '-f', 'compose.yaml', ...args], {
    cwd: __dirname,
    env: { ...process.env, EZTICKET_LAB_PORT: '' },
    encoding: 'utf8',
    stdio: ['pipe', 'pipe', 'inherit'],
    ...options,
  });
}

function changeRbac(caseId, phase) {
  compose(['exec', '-T', 'db', 'psql', '-X', '-q', '-U', 'ezlab', '-d', 'ezticket_api_lab',
    '-v', 'rid=' + runId, '-v', 'case_id=' + caseId, '-v', 'phase=' + phase, '-f', '-'],
    { input: sql, timeout: 20000 });
}

async function waitForSeed(baseUrl) {
  const deadline = Date.now() + 120_000;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(baseUrl + '/api/categories', {
        signal: AbortSignal.timeout(3000), redirect: 'error',
      });
      const body = await response.json();
      if (response.ok && body.success && body.data?.length) return;
    } catch {
      // Spring may still be starting or running Flyway.
    }
    await sleep(1500);
  }
  throw new Error('Lab chưa sẵn sàng sau 120 giây. Kiểm tra API danh mục và dữ liệu mẫu.');
}

async function runGroup(groups, environment, port, caseId = '') {
  const label = 'API-' + (caseId || '01-25');
  const file = join(reports, label + '.xml');
  const expected = groups.flatMap(group => group.item);
  const summary = await run({
    collection, environment,
    folder: groups.map(group => group.name),
    iterationData: [{ newmanPort: port }],
    envVar: [{ key: 'sqlCase', value: caseId }],
    bail: true, ignoreRedirects: true, insecureFileRead: false,
    delayRequest: 300, timeoutRequest: 15000, timeoutScript: 5000, timeout: 180000,
    reporters: ['junit'], reporter: { junit: { export: file } },
  });

  // A skipped request can produce zero failures. Require every expected
  // request to run in order, receive a response and pass its assertions.
  const { executions, failures, stats } = summary.run;
  const failed = expected.find((item, i) => {
    const result = executions[i];
    return result?.item.name !== item.name || !result.response ||
      !result.assertions?.length || result.assertions.some(a => a.skipped || a.error);
  });
  if (failures.length || failed || executions.length !== expected.length || stats.requests.failed) {
    const last = executions.at(-1);
    const name = failed?.name || last?.item.name || label;
    const reason = failures[0]?.error?.name || 'thiếu request hoặc assertion';
    throw new Error(name + ' — ' + reason + ', HTTP ' + (last?.response?.code ?? '?') + '. Xem ' + file);
  }
  if (!statSync(file).size) throw new Error('Báo cáo JUnit trống ' + file);
  console.log(label + ' đạt ' + stats.requests.total + ' request, ' + stats.assertions.total + ' assertion.');
  return { environment: summary.environment.toJSON(), assertions: stats.assertions.total };
}

async function testApi() {
  const binding = compose(['port', 'api', '8080']).trim();
  if (!/^127\.0\.0\.1:\d+$/.test(binding)) throw new Error('Docker chưa cấp cổng loopback cho lab.');
  const port = Number(binding.split(':')[1]);
  if ([8080, 18080].includes(port)) throw new Error('Cổng trùng với website hoặc lab thủ công.');
  const baseUrl = 'http://' + binding;
  console.log('Chờ backend kiểm thử tại ' + baseUrl);
  await waitForSeed(baseUrl);

  // All credentials and issued tokens live only in the temporary lab and memory.
  const values = {
    runId, baseUrl,
    adminPassword: compose(['exec', '-T', 'api', 'cat', '/lab/admin']).trim(),
    passwordA: randomBytes(24).toString('hex'),
    passwordB: randomBytes(24).toString('hex'),
  };
  const environment = structuredClone(template);
  for (const entry of environment.values) {
    if (Object.hasOwn(values, entry.key)) entry.value = values[entry.key];
  }

  const groups = collection.item;
  const core = groups.slice(0, 9);
  const sqlGroups = groups.slice(9);
  const items = groups.flatMap(group => group.item);
  const cases = new Set(items.map(item => item.name.match(/^API-(\d{2})/)?.[1]).filter(Boolean));
  if (items.length !== 60 || cases.size !== 30 || sqlGroups.length !== 5) {
    throw new Error('Kiểm tra lại phạm vi bộ test gồm 30 ca API và 60 request.');
  }
  let result = await runGroup(core, environment, port);
  let assertions = result.assertions;
  // Reuse the original JWTs so a role change must take effect without logging in again.
  for (const [index, group] of sqlGroups.entries()) {
    const caseId = String(26 + index);
    if (!group.item.every(item => item.name.startsWith('API-' + caseId))) {
      throw new Error('Sai nhóm SQL cho API-' + caseId);
    }
    changeRbac(caseId, 'apply');
    try {
      result = await runGroup([group], result.environment, port, caseId);
      assertions += result.assertions;
    } finally {
      changeRbac(caseId, 'restore');
    }
  }
  return 'Đạt ' + cases.size + ' ca API, ' + items.length + ' request, ' + assertions + ' assertion.';
}

async function main() {
  if (template.values.some(entry => entry.type === 'secret' && entry.value)) {
    throw new Error('Hãy để trống mật khẩu và token trong Environment mẫu trước khi chạy.');
  }
  mkdirSync(reports, { recursive: true });
  console.log('Tạo lab Docker riêng ' + project);
  let summary;
  try {
    compose(['up', '-d', '--build'], { stdio: 'inherit' });
    summary = await testApi();
  } finally {
    compose(['down', '--volumes', '--rmi', 'local'], { stdio: 'inherit' });
  }
  console.log(summary);
  console.log('Báo cáo JUnit trong ' + reports);
}

main().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
