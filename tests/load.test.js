/**
 * ─────────────────────────────────────────────────────────────────────────────
 *  LOAD TEST — Charge nominale (scénario de montée en charge progressive)
 *  Usage : k6 run tests/load.test.js
 *  Avec Grafana : k6 run --out influxdb=http://localhost:8086/k6 tests/load.test.js
 * ─────────────────────────────────────────────────────────────────────────────
 */
import http from 'k6/http';
import { check, group, sleep } from 'k6';
import { Rate, Trend, Counter, Gauge } from 'k6/metrics';
import { htmlReport } from 'https://raw.githubusercontent.com/benc-uk/k6-reporter/main/dist/bundle.js';
import { textSummary } from 'https://jslib.k6.io/k6-summary/0.0.1/index.js';
import * as helpers from '../scenarios/helpers.js';

// ── Custom metrics ──────────────────────────────────────────────────────────
const errorRate        = new Rate('error_rate');
const loginDuration    = new Trend('login_duration_ms', true);
const browseDuration   = new Trend('browse_duration_ms', true);
const checkoutDuration = new Trend('checkout_duration_ms', true);
const activeUsers      = new Gauge('active_users');
const txSuccess        = new Counter('transactions_success');
const txFailed         = new Counter('transactions_failed');

// ── Profil de charge (ramp-up → plateau → ramp-down) ───────────────────────
export const options = {
  stages: [
    { duration: '2m',  target: 10  },   // Ramp-up progressif
    { duration: '5m',  target: 10  },   // Plateau charge nominale
    { duration: '2m',  target: 20  },   // Montée en charge
    { duration: '5m',  target: 20  },   // Plateau charge haute
    { duration: '2m',  target: 0   },   // Ramp-down
  ],
  thresholds: {
    // SLA contractuels
    'http_req_duration':                   ['p(90)<800', 'p(95)<1200', 'p(99)<2000'],
    'http_req_failed':                     ['rate<0.02'],
    'error_rate':                          ['rate<0.02'],
    // Business metrics
    'login_duration_ms':                   ['p(95)<1000'],
    'browse_duration_ms':                  ['p(95)<500'],
    'checkout_duration_ms':                ['p(95)<1500'],
    // Par groupe
    'http_req_duration{group:::Login}':    ['p(95)<1000'],
    'http_req_duration{group:::Browsing}': ['p(95)<600'],
  },
  // Tags globaux pour Grafana
  tags: {
    testType: 'load',
    environment: __ENV.ENV || 'staging',
    version: __ENV.APP_VERSION || 'unknown',
  },
};

const BASE_URL = __ENV.BASE_URL || 'https://test-api.k6.io';

// ── Setup : récupère token auth ─────────────────────────────────────────────
export function setup() {
  console.log(`🚀 Starting load test against: ${BASE_URL}`);
  const loginRes = http.post(`${BASE_URL}/auth/token/login/`, JSON.stringify({
    username: __ENV.TEST_USER     || 'test_user',
    password: __ENV.TEST_PASSWORD || 'test_password',
  }), { headers: { 'Content-Type': 'application/json' } });

  if (loginRes.status !== 200) {
    console.warn(`⚠️  Auth failed (${loginRes.status}) — running without token`);
    return { token: null };
  }

  const body = JSON.parse(loginRes.body);
  console.log('✅ Auth token obtained');
  return { token: body.access || null };
}

// ── Scénario principal ──────────────────────────────────────────────────────
export default function (data) {
  activeUsers.add(1);

  const authHeaders = {
    headers: {
      'Content-Type':  'application/json',
      'Accept':         'application/json',
      ...(data.token ? { 'Authorization': `Bearer ${data.token}` } : {}),
    },
    timeout: '15s',
    tags: { user: `vu_${__VU}` },
  };

  // ── Groupe 1 : Login ──────────────────────────────────────────────────────
  group('Login', () => {
    const start = Date.now();
    const res   = http.post(`${BASE_URL}/auth/token/login/`,
      JSON.stringify({ username: 'test_user', password: 'test_password' }),
      authHeaders
    );
    loginDuration.add(Date.now() - start);

    const ok = check(res, {
      '✅ Login 200':        (r) => r.status === 200,
      '✅ Login has token':  (r) => {
        try { return !!JSON.parse(r.body).access; }
        catch { return false; }
      },
      '✅ Login < 1000ms':   (r) => r.timings.duration < 1000,
    });
    errorRate.add(!ok);
    if (ok) txSuccess.add(1); else txFailed.add(1);
  });

  sleep(helpers.randomSleep(1, 3));

  // ── Groupe 2 : Browsing ───────────────────────────────────────────────────
  group('Browsing', () => {
    const start = Date.now();
    const res   = http.get(`${BASE_URL}/public/crocodiles/`, authHeaders);
    browseDuration.add(Date.now() - start);

    const ok = check(res, {
      '✅ List 200':            (r) => r.status === 200,
      '✅ List not empty':       (r) => {
        try { return JSON.parse(r.body).length > 0; }
        catch { return false; }
      },
      '✅ List < 500ms':         (r) => r.timings.duration < 500,
    });
    errorRate.add(!ok);

    // Détail d'un item
    if (ok) {
      const items = JSON.parse(res.body);
      const item  = items[Math.floor(Math.random() * items.length)];
      const detailRes = http.get(`${BASE_URL}/public/crocodiles/${item.id}/`, authHeaders);
      check(detailRes, {
        '✅ Detail 200':     (r) => r.status === 200,
        '✅ Detail < 400ms': (r) => r.timings.duration < 400,
      });
    }
  });

  sleep(helpers.randomSleep(2, 5));

  // ── Groupe 3 : Write operation ────────────────────────────────────────────
  group('Write', () => {
    const payload = JSON.stringify({
      name:      `Test_VU${__VU}_ITER${__ITER}`,
      sex:       'M',
      date_of_birth: '2020-01-01',
    });
    const res = http.post(`${BASE_URL}/my/crocodiles/`, payload, authHeaders);
    const ok  = check(res, {
      '✅ Create 200 or 201': (r) => r.status === 200 || r.status === 201,
      '✅ Create < 1000ms':   (r) => r.timings.duration < 1000,
    });
    errorRate.add(!ok);
    if (ok) txSuccess.add(1); else txFailed.add(1);
  });

  sleep(helpers.randomSleep(1, 2));
  activeUsers.add(-1);
}

// ── Teardown ────────────────────────────────────────────────────────────────
export function teardown(data) {
  console.log('🏁 Load test completed');
}

// ── Rapport ─────────────────────────────────────────────────────────────────
export function handleSummary(data) {
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  return {
    [`results/load-report-${timestamp}.html`]: htmlReport(data),
    'results/load-latest.html':                htmlReport(data),
    'results/load-summary.json':               JSON.stringify(data, null, 2),
    stdout: textSummary(data, { indent: ' ', enableColors: true }),
  };
}
