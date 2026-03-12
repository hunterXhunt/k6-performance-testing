/**
 * ─────────────────────────────────────────────────────────────────────────────
 *  STRESS TEST — Trouver le point de rupture de l'application
 *  Usage : k6 run tests/stress.test.js
 * ─────────────────────────────────────────────────────────────────────────────
 */
import http from 'k6/http';
import { check, sleep } from 'k6';
import { Rate, Trend } from 'k6/metrics';
import { htmlReport } from 'https://raw.githubusercontent.com/benc-uk/k6-reporter/main/dist/bundle.js';
import { textSummary } from 'https://jslib.k6.io/k6-summary/0.0.1/index.js';

const errorRate    = new Rate('error_rate');
const responseTime = new Trend('response_time_ms', true);

// ── Montée exponentielle jusqu'au point de rupture ──────────────────────────
export const options = {
  stages: [
    { duration: '2m', target: 20  },
    { duration: '2m', target: 50  },
    { duration: '2m', target: 100 },
    { duration: '2m', target: 200 },
    { duration: '2m', target: 300 },   // Zone de stress
    { duration: '2m', target: 400 },   // Au-delà des limites
    { duration: '5m', target: 400 },   // Maintien sous stress
    { duration: '3m', target: 0   },   // Recovery
  ],
  thresholds: {
    http_req_duration: ['p(99)<3000'],  // SLA très souple en stress
    http_req_failed:   ['rate<0.10'],   // Tolérer jusqu'à 10% d'erreurs
    error_rate:        ['rate<0.10'],
  },
  tags: { testType: 'stress', environment: __ENV.ENV || 'staging' },
};

const BASE_URL = __ENV.BASE_URL || 'https://test-api.k6.io';

export default function () {
  const res = http.get(`${BASE_URL}/public/crocodiles/`, {
    headers: { 'Accept': 'application/json' },
    tags:    { scenario: 'stress-main' },
  });

  const ok = check(res, {
    'Status 2xx':       (r) => r.status >= 200 && r.status < 300,
    'Response < 3s':    (r) => r.timings.duration < 3000,
    'Body not empty':   (r) => r.body && r.body.length > 0,
  });

  errorRate.add(!ok);
  responseTime.add(res.timings.duration);

  // Log les dégradations
  if (res.timings.duration > 1000) {
    console.warn(`⚠️  Slow response: ${res.timings.duration}ms — VUs: ${__VU}`);
  }
  if (res.status >= 500) {
    console.error(`❌ Server error: ${res.status} — VUs: ${__VU}`);
  }

  sleep(0.5);
}

export function handleSummary(data) {
  return {
    'results/stress-report.html': htmlReport(data),
    'results/stress-summary.json': JSON.stringify(data, null, 2),
    stdout: textSummary(data, { indent: ' ', enableColors: true }),
  };
}
