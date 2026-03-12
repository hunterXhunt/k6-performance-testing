/**
 * ─────────────────────────────────────────────────────────────────────────────
 *  SOAK TEST (ENDURANCE) — Charge normale sur longue durée → fuites mémoire
 *  Usage : k6 run tests/soak.test.js
 *  Durée : ~2h30 — à lancer en nightly CI
 * ─────────────────────────────────────────────────────────────────────────────
 */
import http from 'k6/http';
import { check, sleep } from 'k6';
import { Rate, Trend, Counter } from 'k6/metrics';
import { htmlReport } from 'https://raw.githubusercontent.com/benc-uk/k6-reporter/main/dist/bundle.js';
import { textSummary } from 'https://jslib.k6.io/k6-summary/0.0.1/index.js';

const errorRate    = new Rate('error_rate');
const responseTime = new Trend('response_time_ms', true);
const totalReqs    = new Counter('total_requests');

export const options = {
  stages: [
    { duration: '10m', target: 25  },   // Ramp-up doux
    { duration: '2h',  target: 25  },   // Charge stable sur 2h
    { duration: '10m', target: 0   },   // Ramp-down
  ],
  thresholds: {
    // Les seuils doivent tenir sur TOUTE la durée
    'http_req_duration': ['p(95)<1000', 'p(99)<2000'],
    'http_req_failed':   ['rate<0.02'],
    'error_rate':        ['rate<0.02'],
    // Détecter la dégradation progressive (memory leak = temps qui augmente)
    'response_time_ms':  ['p(50)<500'],
  },
  tags: { testType: 'soak' },
};

const BASE_URL = __ENV.BASE_URL || 'https://test-api.k6.io';

export default function () {
  // Simuler un parcours complet
  const endpoints = [
    `${BASE_URL}/public/crocodiles/`,
    `${BASE_URL}/public/crocodiles/1/`,
    `${BASE_URL}/public/crocodiles/2/`,
  ];

  for (const url of endpoints) {
    const res = http.get(url, { headers: { 'Accept': 'application/json' } });
    totalReqs.add(1);

    const ok = check(res, {
      'Status 200':    (r) => r.status === 200,
      'Under 1000ms':  (r) => r.timings.duration < 1000,
    });

    errorRate.add(!ok);
    responseTime.add(res.timings.duration);

    // Alert si dégradation détectée
    if (res.timings.duration > 800) {
      console.warn(`⚠️  Potential memory leak / degradation detected: ${res.timings.duration}ms at iteration ${__ITER}`);
    }

    sleep(1);
  }

  sleep(2);
}

export function handleSummary(data) {
  return {
    'results/soak-report.html':   htmlReport(data),
    'results/soak-summary.json':  JSON.stringify(data, null, 2),
    stdout: textSummary(data, { indent: ' ', enableColors: true }),
  };
}
