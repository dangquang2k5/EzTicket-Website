import http from 'k6/http';
import { check, sleep } from 'k6';
import { Counter, Rate } from 'k6/metrics';
import { endpoints, plan, smoke, validPayload } from './scenarios.js';

const stage = [...plan, smoke].find(s => s.name === __ENV.STAGE);
const catalog = JSON.parse(__ENV.CATALOG || '[]');
if (!stage || !catalog.length) throw new Error('Hãy khởi động bằng node tests/k6/run.js');

const invalidPayloads = new Counter('invalid_payloads');
const under300 = new Rate('success_under_300ms');
const routes = Object.keys(endpoints);
const mixed = stage.route === 'mixed';

export const options = {
  vus: stage.vus,
  duration: stage.seconds + 's',
  maxRedirects: 0,
  summaryTrendStats: ['avg', 'min', 'med', 'max', 'p(95)', 'p(99)', 'count'],
  thresholds: {
    http_reqs: ['count>=' + stage.vus],
    http_req_failed: [mixed ? 'rate==0' : 'rate<0.01'],
    checks: [mixed ? 'rate==1' : 'rate>0.99'],
    invalid_payloads: ['count==0'],
    ...(mixed ? {} : { http_req_duration: ['p(95)<500'] }),
  },
};

export default function () {
  // Warm-up and smoke assign one VU to each endpoint. Each measured run targets just one.
  const route = mixed ? routes[(__VU - 1) % routes.length] : stage.route;
  const event = catalog[(__VU - 1 + __ITER) % catalog.length];
  const path = endpoints[route].path.replace('{slug}', encodeURIComponent(event.slug)).replace('{id}', event.id);
  const response = http.get('http://api:8080' + path, {
    tags: { name: route }, timeout: '5s', responseCallback: http.expectedStatuses(200),
  });

  let valid = false;
  if (response.status === 200 && /^application\/json\b/i.test(response.headers['Content-Type'] || '')) {
    try {
      valid = validPayload(route, response.json(), catalog, event);
    } catch {
      // A response labelled JSON may contain an empty or truncated body.
    }
  }
  check(response, {
    [route + ' HTTP 200']: r => r.status === 200,
    [route + ' JSON hợp lệ']: () => valid,
  });
  invalidPayloads.add(response.status === 200 && !valid ? 1 : 0);
  under300.add(response.status === 200 && valid && response.timings.duration < 300);
  sleep(1);
}

// Keep the native metrics and thresholds. The runner also adds container samples.
export function handleSummary(data) {
  return { stdout: JSON.stringify(data) };
}
