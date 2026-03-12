/**
 * ─────────────────────────────────────────────────────────────────────────────
 *  HELPERS — Utilitaires partagés entre tous les tests
 * ─────────────────────────────────────────────────────────────────────────────
 */

/**
 * Sleep aléatoire entre min et max secondes (simule comportement humain)
 */
export function randomSleep(min = 1, max = 3) {
  return Math.random() * (max - min) + min;
}

/**
 * Génère un payload user aléatoire
 */
export function randomUser(prefix = 'test') {
  const id = Math.random().toString(36).substring(2, 8);
  return {
    username: `${prefix}_${id}`,
    email:    `${prefix}_${id}@perf.test`,
    password: 'PerfTest@2025!',
  };
}

/**
 * Log coloré selon le statut HTTP
 */
export function logResponse(res, label = '') {
  const dur    = res.timings.duration.toFixed(0);
  const status = res.status;
  if (status >= 500) {
    console.error(`❌ [${label}] ${status} — ${dur}ms`);
  } else if (status >= 400) {
    console.warn(`⚠️  [${label}] ${status} — ${dur}ms`);
  } else if (parseInt(dur) > 1000) {
    console.warn(`🐢 [${label}] ${status} — ${dur}ms (SLOW)`);
  } else {
    console.log(`✅ [${label}] ${status} — ${dur}ms`);
  }
}

/**
 * Calcule le percentile d'un tableau de valeurs
 */
export function percentile(values, p) {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const index  = Math.ceil((p / 100) * sorted.length) - 1;
  return sorted[Math.max(0, index)];
}

/**
 * Headers communs avec authentification optionnelle
 */
export function buildHeaders(token = null) {
  return {
    headers: {
      'Content-Type': 'application/json',
      'Accept':        'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    timeout: '15s',
  };
}

/**
 * Parse la réponse JSON sans crash
 */
export function safeJson(res) {
  try {
    return JSON.parse(res.body);
  } catch {
    return null;
  }
}
