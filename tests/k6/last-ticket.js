import http from 'k6/http';
import { check } from 'k6';
import { Counter } from 'k6/metrics';

const wins = new Counter('holds_won');
const conflicts = new Counter('holds_rejected');
const buyers = 20;
export const options = {
  scenarios: { last_ticket: { executor: 'per-vu-iterations', vus: buyers, iterations: 1, maxDuration: '30s' } },
  thresholds: {
    holds_won: ['count==1'], holds_rejected: ['count==19'],
    checks: ['rate==1'], http_req_failed: ['rate==0'],
  },
};

const api = 'http://api:8080/api';
const headers = { 'Content-Type': 'application/json' };

export function setup() {
  const tokens = [];
  for (let i = 0; i < buyers; i++) {
    const account = { email: 'race' + i + '@example.test', password: __ENV.LAB_PASSWORD };
    const registration = http.post(api + '/auth/register',
      JSON.stringify({ ...account, fullName: 'Race Buyer ' + i }), { headers });
    if (![200, 201].includes(registration.status)) throw new Error('Registration failed ' + registration.status);
    const login = http.post(api + '/auth/login', JSON.stringify(account), { headers });
    if (login.status !== 200 || !login.json('accessToken')) throw new Error('Login failed');
    tokens.push(login.json('accessToken'));
  }
  return tokens;
}

export default function (tokens) {
  const body = JSON.stringify({ items: [{ ticketTypeId: Number(__ENV.TIER), quantity: 1 }] });
  const res = http.post(api + '/bookings/hold', body, {
    headers: { ...headers, Authorization: 'Bearer ' + tokens[__VU - 1] },
    responseCallback: http.expectedStatuses(201, 409),
  });
  const won = res.status === 201 && !!res.json('data.orderId');
  const rejected = res.status === 409 && ['TICKET_BUSY', 'TICKET_SOLD_OUT'].includes(res.json('errorCode'));
  wins.add(won ? 1 : 0);
  conflicts.add(rejected ? 1 : 0);
  check(res, { 'hold created or refused for stock contention': () => won || rejected });
}
