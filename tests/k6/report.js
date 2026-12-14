import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { endpoints } from './scenarios.js';

const units = { B: 1, kB: 1000, MB: 1e6, GB: 1e9, KiB: 1024, MiB: 1024 ** 2, GiB: 1024 ** 3 };

export function parseSample(text, containers, timestamp) {
  const rows = [];
  for (const line of text.split(/\r?\n/)) {
    const [name, cpu, ram] = line.split('|');
    const match = ram?.match(/^([\d.]+)\s*([A-Za-z]+)\s*\//);
    const cpuPercent = parseFloat(cpu);
    if (!containers[name] || !match || !units[match[2]] || !Number.isFinite(cpuPercent)) continue;
    rows.push({ timestamp, service: containers[name], cpuPercent, memoryMiB: Number(match[1]) * units[match[2]] / 1024 ** 2 });
  }
  return rows;
}

function resources(samples) {
  const result = {};
  for (const service of ['api', 'db', 'redis']) {
    const rows = samples.filter(s => s.service === service);
    if (!rows.length) continue;
    result[service] = {
      count: rows.length,
      avgCpu: rows.reduce((sum, r) => sum + r.cpuPercent, 0) / rows.length,
      maxCpu: Math.max(...rows.map(r => r.cpuPercent)),
      maxMiB: Math.max(...rows.map(r => r.memoryMiB)),
    };
  }
  return result;
}

export function summarize(stage, data, samples, code) {
  const m = data.metrics;
  const duration = m?.http_req_duration?.values;
  const requests = m?.http_reqs?.values?.count;
  const checks = m?.checks?.values;
  if (!requests || duration?.count !== requests || checks?.passes + checks?.fails !== 2 * requests) {
    throw new Error('Thiếu yêu cầu hoặc kết quả kiểm tra trong báo cáo ' + stage.name);
  }
  const problems = [];
  const expected = stage.route === 'mixed' ? Object.keys(endpoints) : [stage.route];
  const routeChecks = data.root_group?.checks ?? [];
  for (const route of expected) {
    const ran = routeChecks.some(c => c.name === route + ' HTTP 200' && c.passes + c.fails > 0);
    if (!ran) problems.push('Chưa gọi ' + route);
  }
  if (m.vus_max?.values.max !== stage.vus || data.state?.testRunDurationMs < stage.seconds * 1000 - 100) {
    problems.push('Chưa chạy đủ số VU hoặc thời lượng đã định');
  }
  const metrics = ['http_reqs', 'http_req_failed', 'checks', 'invalid_payloads'];
  if (stage.route !== 'mixed') metrics.push('http_req_duration');
  for (const metric of metrics) {
    const thresholds = Object.entries(m[metric]?.thresholds ?? {});
    if (!thresholds.length) problems.push('Thiếu ngưỡng ' + metric);
    for (const [goal, result] of thresholds) {
      if (result.ok !== true) problems.push(metric + ' ' + goal);
    }
  }
  if (code !== 0 && !problems.length) problems.push('k6 kết thúc với mã ' + code);
  const row = {
    ...stage, passed: !problems.length, problems, requests, rps: m.http_reqs.values.rate,
    avg: duration.avg, p95: duration['p(95)'], p99: duration['p(99)'], max: duration.max,
    failureRate: m.http_req_failed.values.rate, invalidPayloads: m.invalid_payloads?.values.count,
    checkRate: checks.rate, checksPassed: checks.passes, checksFailed: checks.fails,
    under300: m.success_under_300ms?.values.rate,
    elapsedMs: data.state.testRunDurationMs, resources: resources(samples), samples,
  };
  if (![row.rps, row.avg, row.p95, row.p99, row.max, row.failureRate, row.invalidPayloads, row.checkRate,
    row.under300, row.elapsedMs].every(Number.isFinite)) throw new Error('Thiếu số liệu của ' + stage.name);
  return row;
}

const number = n => n.toFixed(2);
const percent = n => number(n * 100) + '%';
const escape = value => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
const labels = { api: 'Backend', db: 'PostgreSQL', redis: 'Redis' };
const title = r => (endpoints[r.route]?.label ?? (r.name === 'warmup' ? 'Làm nóng' : 'Chạy thử')) + ' · ' + r.vus + ' VU';

function html(report) {
  const { stages, results, catalog } = report;
  const measured = results.filter(r => r.route !== 'mixed');
  const failed = results.find(r => !r.passed);
  const status = failed ? 'Không đạt' : results.length === stages.length ? 'Đạt' : 'Chưa hoàn tất';
  const max = Math.max(500, ...measured.map(r => r.p95));
  const resourceRows = results.flatMap(r => Object.entries(labels).map(([key, name]) => {
    const stats = r.resources[key];
    return `<tr><td>${title(r)}</td><td>${name}</td>${stats ?
      `<td>${stats.count}</td><td>${number(stats.avgCpu)}%</td><td>${number(stats.maxCpu)}%</td><td>${number(stats.maxMiB)}</td>` :
      '<td colspan="4">Chưa thu được mẫu</td>'}</tr>`;
  }));
  return `<!doctype html><html lang="vi"><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1"><title>EzTicket · Kiểm thử k6</title>
<style>
*{box-sizing:border-box}body{font:15px/1.55 "Segoe UI",sans-serif;color:#172c42;background:#f3f6fa;margin:0}
main{max-width:1160px;padding:24px 16px;margin:auto}header{background:#0e2b45;color:white;padding:26px;border-radius:14px}
h1,h2,p{margin:0 0 .55em}h1{font-size:clamp(22px,4vw,32px)}h2,summary{font-size:19px;font-weight:650}
header p{color:#dbeafe}header a{color:#94f3dd;margin-right:18px}section,details{padding:18px;background:white;margin:16px 0;border-radius:12px}
.scroll{overflow:auto}table{border-collapse:collapse;width:100%;font-variant-numeric:tabular-nums}
td,th{text-align:right;border-bottom:1px solid #dae3ed;white-space:nowrap;padding:9px}
th{font-size:13px;background:#f1f6fb}td:first-child,th:first-child{text-align:left}a{color:#285a92}
summary{cursor:pointer}small{font-size:13px;color:#465b71}code{overflow-wrap:anywhere}
.bar{display:grid;grid-template-columns:220px auto 100px;align-items:center;margin:10px 0}
.track{height:14px;background:#e7eef6;border-radius:6px;overflow:hidden}i{display:block;height:100%;background:#087d71}
.bar b{text-align:right}.bad{color:#b52b28}.good{color:#087466}i.bad{background:#b52b28}
@media(max-width:620px){.bar{grid-template-columns:auto 85px}.track{grid-row:2;grid-column:1/3}section{padding:12px}}
@media print{body{background:white}header,header p,header a{color:#172c42}table{font-size:11px}td,th{padding:4px}section{break-inside:avoid}}
</style><main>
<header><h1>EzTicket · Kiểm thử tải API</h1>
<p>${status} · ${results.length}/${stages.length} lượt · ${escape(report.startedAt)} (UTC)</p>
<a href="summary.json">Dữ liệu tổng hợp</a><a href="results.csv">Bảng CSV</a></header>
${failed ? `<section class="bad">Đã dừng tại ${title(failed)}. Tiêu chí chưa đạt gồm ${escape(failed.problems.join(', '))}.</section>` : ''}
${measured.length ? `<section><h2>Thời gian phản hồi p95</h2>
<p>Khoảng 95% yêu cầu hoàn thành trong thời gian dưới đây. Mục tiêu của từng lượt là dưới 500 ms.</p>
${measured.map(r => `<div class="bar"><span>${title(r)}</span><div class="track"><i class="${r.p95 >= 500 ? 'bad' : ''}" style="width:${r.p95 / max * 100}%"></i></div><b>${number(r.p95)} ms</b></div>`).join('')}
<small>Thang đo từ 0 đến ${number(max)} ms. Mỗi người dùng ảo (VU) nghỉ 1 giây sau mỗi yêu cầu.</small></section>` : ''}
<section><h2>Kết quả từng lượt</h2><p>Nhấn vào tên lượt để mở JSON gốc của k6. Đơn vị thời gian phản hồi là mili giây.</p>
<div class="scroll"><table><thead><tr><th>Kịch bản</th><th>Giây</th><th>Yêu cầu</th><th>Req/s</th><th>TB</th><th>p95</th><th>p99</th><th>Max</th><th>Lỗi HTTP</th><th>Sai dữ liệu</th><th>Đúng &lt;300 ms</th><th>Kết quả</th></tr></thead>
<tbody>${results.map(r => `<tr><td><a href="${r.name}.json">${title(r)}</a></td><td>${r.seconds}</td><td>${r.requests}</td><td>${number(r.rps)}</td><td>${number(r.avg)}</td><td>${number(r.p95)}</td><td>${number(r.p99)}</td><td>${number(r.max)}</td><td>${percent(r.failureRate)}</td><td>${r.invalidPayloads}</td><td>${percent(r.under300)}</td><td class="${r.passed ? 'good' : 'bad'}">${r.passed ? 'Đạt' : 'Không đạt'}</td></tr>`).join('')}</tbody></table></div>
<small>Lượt đo yêu cầu p95 &lt; 500 ms, lỗi HTTP &lt; 1%, trên 99% kiểm tra đạt và không có HTTP 200 sai dữ liệu. Làm nóng và chạy thử chỉ kiểm tra tính đúng đắn.</small></section>
<details open><summary>Tài nguyên các container</summary>
<p>CPU 100% tương ứng khoảng một lõi logic. Các giá trị cao nhất chỉ tính trên số mẫu thu được.</p>
<div class="scroll"><table><thead><tr><th>Lượt</th><th>Dịch vụ</th><th>Mẫu</th><th>CPU TB</th><th>CPU cao nhất</th><th>RAM cao nhất (MiB)</th></tr></thead><tbody>${resourceRows.join('')}</tbody></table></div></details>
<section><h2>Điều kiện đo</h2>
<p>${escape(report.cpu)} · RAM máy ${number(report.hostBytes / 1024 ** 3)} GiB<br>
Docker ${escape(report.dockerVersion)} · ${report.dockerCpus} CPU logic · ${number(report.dockerBytes / 1024 ** 3)} GiB · ${escape(report.image)}</p>
<p>${catalog.length} sự kiện, ${catalog.reduce((s, e) => s + e.showingIds.length, 0)} suất, ${catalog.reduce((s, e) => s + e.tierRefs.length, 0)} hạng vé. Bộ tạo tải và backend dùng chung máy, với dữ liệu mẫu trong lab riêng. Kết quả chỉ mô tả các API đọc trong môi trường này.</p>
${Object.values(endpoints).map(e => `<div><code>GET ${escape(e.path)}</code></div>`).join('')}
</section></main></html>`;
}

export function writeReports(output, report) {
  const fields = ['name', 'route', 'vus', 'seconds', 'requests', 'rps', 'avg', 'p95', 'p99', 'max',
    'failureRate', 'invalidPayloads', 'checksPassed', 'checksFailed', 'checkRate', 'under300', 'passed'];
  const csv = [fields.join(','), ...report.results.map(row => fields.map(key => row[key]).join(','))].join('\r\n');
  writeFileSync(join(output, 'summary.json'), JSON.stringify(report, null, 2) + '\n');
  writeFileSync(join(output, 'results.csv'), csv + '\r\n');
  writeFileSync(join(output, 'index.html'), html(report));
}
