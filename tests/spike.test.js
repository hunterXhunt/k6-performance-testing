/**
 * ─────────────────────────────────────────────────────────────────────────────
 *  SPIKE TEST — Pic de charge soudain (ex: ouverture des ventes, promo flash)
 *  Usage : k6 run tests/spike.test.js
 * ─────────────────────────────────────────────────────────────────────────────
 */
import http from 'k6/http';
import { check, sleep } from 'k6';
import { Rate, Trend } from 'k6/metrics';
import { htmlReport } from 'https://raw.githubusercontent.com/benc-uk/k6-reporter/main/dist/bundle.js';
import { textSummary } from 'https://jslib.k6.io/k6-summary/0.0.1/index.js';

const errorRate    = new Rate('error_rate');
const responseTime = new Trend('response_time_ms', true);

// ── Pic brutal en 10 secondes ────────────────────────────────────────────────
export const options = {
  stages: [
    { duration: '1m',  target: 10  },   // Baseline normale
    { duration: '10s', target: 500 },   // ⚡ SPIKE soudain
    { duration: '3m',  target: 500 },   // Maintien du pic
    { duration: '10s', target: 10  },   // Retour brutal
    { duration: '3m',  target: 10  },   // Recovery — l'app se stabilise ?
    { duration: '1m',  target: 0   },
  ],
  thresholds: {
    http_req_duration: ['p(95)<5000'],
    http_req_failed:   ['rate<0.15'],
  },
  tags: { testType: 'spike' },
};

const BASE_URL = __ENV.BASE_URL || 'https://test-api.k6.io';

export default function () {
  const res = http.get(`${BASE_URL}/public/crocodiles/`, {
    headers: { 'Accept': 'application/json' },
  });

  const ok = check(res, {
    'Status OK':     (r) => r.status === 200,
    'Response < 5s': (r) => r.timings.duration < 5000,
  });

  errorRate.add(!ok);
  responseTime.add(res.timings.duration);
  sleep(1);
}

export function handleSummary(data) {
  return {
    'results/spike-report.html':   htmlReport(data),
    'results/spike-summary.json':  JSON.stringify(data, null, 2),
    stdout: textSummary(data, { indent: ' ', enableColors: true }),
  };
}
