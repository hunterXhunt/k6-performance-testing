# 🚀 K6 Performance Testing Framework

> Framework de tests de performance complet avec **K6**, **Grafana**, **InfluxDB** et **GitHub Actions CI/CD**.
> 
> Smoke · Load · Stress · Spike · Soak — avec dashboards visuels et rapports HTML auto-générés.

---

## 📋 Table des matières

- [Architecture](#architecture)
- [Types de tests](#types-de-tests)
- [Démarrage rapide](#démarrage-rapide)
- [Avec Grafana (Docker)](#avec-grafana-docker)
- [CI/CD GitHub Actions](#cicd-github-actions)
- [Métriques & SLA](#métriques--sla)
- [Structure du projet](#structure-du-projet)
- [Personnalisation](#personnalisation)

---

## Architecture

```
k6-performance-project/
├── tests/                    # Scénarios de test
│   ├── smoke.test.js         # 💨 Validation rapide (1 VU / 1 min)
│   ├── load.test.js          # 📈 Charge nominale (ramp-up progressif)
│   ├── stress.test.js        # 💥 Point de rupture (montée exponentielle)
│   ├── spike.test.js         # ⚡ Pic de charge soudain
│   └── soak.test.js          # 🌊 Endurance (charge stable sur 2h+)
├── scenarios/
│   └── helpers.js            # Utilitaires partagés
├── dashboards/
│   ├── k6-dashboard.json     # Dashboard Grafana prêt à importer
│   └── grafana-provisioning/ # Auto-provisioning Grafana
├── .github/workflows/
│   └── k6-tests.yml          # Pipeline CI/CD GitHub Actions
├── results/                  # Rapports HTML générés (git-ignored)
├── docker-compose.yml        # Stack K6 + InfluxDB + Grafana
└── Makefile                  # Commandes simplifiées
```

```
┌─────────────────────────────────────────────────────────┐
│                                                         │
│   Developer pushes  ──→  GitHub Actions                 │
│                            │                            │
│                    ┌───────▼────────┐                   │
│                    │   K6 Runner    │                   │
│                    └───────┬────────┘                   │
│                            │                            │
│              ┌─────────────▼──────────────┐             │
│              │                            │             │
│        ┌─────▼──────┐            ┌────────▼────────┐    │
│        │  InfluxDB  │            │   HTML Report   │    │
│        │  (metrics) │            │  (artifact)     │    │
│        └─────┬──────┘            └─────────────────┘    │
│              │                                          │
│        ┌─────▼──────┐                                   │
│        │  Grafana   │  ← http://localhost:3000          │
│        │ (dashboard)│                                   │
│        └────────────┘                                   │
└─────────────────────────────────────────────────────────┘
```

---

## Types de tests

| Test | VUs | Durée | Objectif |
|------|-----|-------|----------|
| **Smoke** | 1 | 1 min | Valider que l'app répond |
| **Load** | 10 → 20 | ~16 min | Charge nominale + SLA |
| **Stress** | 20 → 400 | ~20 min | Trouver le point de rupture |
| **Spike** | 10 → 500 | ~9 min | Résilience aux pics soudains |
| **Soak** | 25 | ~2h30 | Fuites mémoire + dégradation lente |

---

## Démarrage rapide

### Prérequis

```bash
# macOS
brew install k6

# Ubuntu/Debian
sudo apt-get install k6

# Windows
winget install k6
```

### Lancer un test

```bash
# Smoke test (le plus rapide — validation de base)
k6 run tests/smoke.test.js

# Load test sur votre environnement
BASE_URL=https://votre-app.com k6 run tests/load.test.js

# Via Makefile (recommandé)
make smoke
make load BASE_URL=https://votre-app.com
```

---

## Avec Grafana (Docker)

```bash
# 1. Démarrer InfluxDB + Grafana
make docker-up

# 2. Grafana → http://localhost:3000 (admin / admin)
#    Import le dashboard : + → Import → Upload dashboards/k6-dashboard.json

# 3. Lancer un test avec export vers Grafana
make docker-load BASE_URL=https://votre-app.com

# 4. Voir les métriques en temps réel sur Grafana 📊
```

**Dashboard Grafana inclus :**

- ⏱ Response Time (p50 / p90 / p95 / p99)
- 👥 Virtual Users over time
- ❌ Error Rate over time
- 🚀 Throughput (req/s)
- 🌐 Network I/O (data sent / received)

---

## CI/CD GitHub Actions

Le pipeline CI/CD déclenche automatiquement les tests :

| Événement | Tests déclenchés |
|-----------|-----------------|
| `push` sur `main`/`develop` | 💨 Smoke |
| Pull Request vers `main` | 💨 Smoke + 📈 Load |
| Nightly (3h du matin) | 💨 Smoke + 📈 Load + 💥 Stress |
| `workflow_dispatch` (manuel) | Au choix : smoke / load / stress / spike |

### Secrets à configurer dans GitHub

```
Settings → Secrets and Variables → Actions

STAGING_URL      → https://votre-app-staging.com
SLACK_WEBHOOK    → https://hooks.slack.com/services/xxx  (optionnel)
```

### Résultats automatiques

- 📊 **HTML Report** → artifact téléchargeable sur chaque run
- 💬 **PR Comment** → métriques p50/p95/p99 et error rate dans le PR
- 📣 **Slack Alert** → notification si stress/spike détecte une dégradation

---

## Métriques & SLA

### Seuils par défaut (thresholds)

```javascript
// Load test
'http_req_duration': ['p(90)<800', 'p(95)<1200', 'p(99)<2000'],
'http_req_failed':   ['rate<0.02'],  // Taux d'erreur < 2%

// Smoke test
'http_req_duration': ['p(95)<500'],
'http_req_failed':   ['rate<0.01'],  // Taux d'erreur < 1%
```

### Métriques custom incluses

| Métrique | Type | Description |
|----------|------|-------------|
| `error_rate` | Rate | % de requêtes en erreur |
| `login_duration_ms` | Trend | Durée du login (p95) |
| `browse_duration_ms` | Trend | Durée du browse (p95) |
| `transactions_success` | Counter | Total transactions OK |
| `transactions_failed` | Counter | Total transactions KO |
| `active_users` | Gauge | VUs actifs en temps réel |

---

## Personnalisation

### Changer l'URL cible

```bash
# Variable d'environnement
k6 run --env BASE_URL=https://votre-app.com tests/load.test.js

# Ou via Makefile
make load BASE_URL=https://votre-app.com
```

### Modifier les seuils SLA

Dans chaque fichier `.test.js`, modifier la section `thresholds` :

```javascript
export const options = {
  thresholds: {
    'http_req_duration': ['p(95)<500'],   // Votre SLA
    'http_req_failed':   ['rate<0.01'],
  },
};
```

### Ajouter un scénario

```javascript
// scenarios/mon-scenario.js
import { group } from 'k6';
import * as helpers from './helpers.js';

export function monScenario(baseUrl, headers) {
  group('Mon scénario', () => {
    // Votre logique ici
  });
}
```

---

## Auteur

**Michel Ange KOUAME** — QA Engineer · ISTQB Certified

🔗 [LinkedIn](https://linkedin.com/in/michel-ange-elie-kouame-8255a3b1) · 🌐 [Portfolio](https://micheLange-kouame.github.io)

---

*Built with K6 · Grafana · InfluxDB · GitHub Actions*
