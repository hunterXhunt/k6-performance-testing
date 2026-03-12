/**
 * ─────────────────────────────────────────────────────────────────────────────
 *  SMOKE TEST — Validation rapide que l'application répond correctement
 *  Usage : k6 run tests/smoke.test.js
 * ─────────────────────────────────────────────────────────────────────────────
 */
import http from 'k6/http';
import { check, sleep } from 'k6';
import { Rate, Trend, Counter } from 'k6/metrics';
import { htmlReport } from 'https://raw.githubusercontent.com/benc-uk/k6-reporter/main/dist/bundle.js';
import { textSummary } from 'https://jslib.k6.io/k6-summary/0.0.1/index.js';

// ── Custom metrics ──────────────────────────────────────────────────────────
const errorRate      = new Rate('error_rate');
const responseTime   = new Trend('response_time_ms', true);
const successCounter = new Counter('successful_requests');

// ── Configuration du test ───────────────────────────────────────────────────
export const options = {
  vus: 1,
  duration: '1m',
  thresholds: {
    http_req_duration: ['p(95)<500'],   // 95% des requêtes < 500ms
    http_req_failed:   ['rate<0.01'],   // Taux d'erreur < 1%
    error_rate:        ['rate<0.01'],
  },
};

const BASE_URL = __ENV.BASE_URL || 'https://test-api.k6.io';

// ── Scénario principal ──────────────────────────────────────────────────────
export default function () {
  const params = {
    headers: {
      'Content-Type': 'application/json',
      'Accept':        'application/json',
    },
    timeout: '10s',
  };

  // ── GET Homepage
  const homeRes = http.get(`${BASE_URL}/`, params);
  const homeOk  = check(homeRes, {
    '✅ Homepage status 200': (r) => r.status === 200,
    '✅ Homepage < 500ms':    (r) => r.timings.duration < 500,
  });
  errorRate.add(!homeOk);
  responseTime.add(homeRes.timings.duration);
  if (homeOk) successCounter.add(1);

  sleep(1);

  // ── GET Public endpoint
  const apiRes = http.get(`${BASE_URL}/public/crocodiles/`, params);
  const apiOk  = check(apiRes, {
    '✅ API status 200':        (r) => r.status === 200,
    '✅ API returns JSON array': (r) => {
      try { return Array.isArray(JSON.parse(r.body)); }
      catch { return false; }
    },
    '✅ API response < 800ms':  (r) => r.timings.duration < 800,
  });
  errorRate.add(!apiOk);
  responseTime.add(apiRes.timings.duration);
  if (apiOk) successCounter.add(1);

  sleep(1);
}

// ── Rapport HTML + texte ────────────────────────────────────────────────────
export function handleSummary(data) {
  return {
    'results/smoke-report.html': htmlReport(data),
    stdout:                       textSummary(data, { indent: ' ', enableColors: true }),
    'results/smoke-summary.json': JSON.stringify(data, null, 2),
  };
}
