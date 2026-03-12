# ─────────────────────────────────────────────────────────────────────────────
#  Makefile — K6 Performance Testing Project
#  Usage : make <target>
# ─────────────────────────────────────────────────────────────────────────────

BASE_URL ?= https://test-api.k6.io
ENV      ?= local

.PHONY: help install smoke load stress spike soak \
        docker-up docker-down docker-smoke docker-load clean

# ── Aide ─────────────────────────────────────────────────────────────────────
help:
	@echo ""
	@echo "  ╔══════════════════════════════════════════════════╗"
	@echo "  ║       K6 Performance Testing — Commands          ║"
	@echo "  ╚══════════════════════════════════════════════════╝"
	@echo ""
	@echo "  🔧 Setup"
	@echo "     make install        Install K6 (macOS/Linux)"
	@echo ""
	@echo "  🧪 Tests (standalone)"
	@echo "     make smoke          Smoke test (1 VU, 1 min)"
	@echo "     make load           Load test (ramp-up progressive)"
	@echo "     make stress         Stress test (trouver le point de rupture)"
	@echo "     make spike          Spike test (pic de charge soudain)"
	@echo "     make soak           Soak test (endurance ~2h30)"
	@echo ""
	@echo "  🐳 Docker + Grafana"
	@echo "     make docker-up      Démarrer InfluxDB + Grafana"
	@echo "     make docker-down    Arrêter les containers"
	@echo "     make docker-smoke   Smoke via Docker avec export Grafana"
	@echo "     make docker-load    Load via Docker avec export Grafana"
	@echo ""
	@echo "  🧹 Utilitaires"
	@echo "     make clean          Supprimer les résultats locaux"
	@echo ""
	@echo "  📌 Variables"
	@echo "     BASE_URL=$(BASE_URL)"
	@echo "     ENV=$(ENV)"
	@echo ""

# ── Installation K6 ──────────────────────────────────────────────────────────
install:
	@echo "📦 Installing K6..."
	@if [ "$$(uname)" = "Darwin" ]; then \
		brew install k6; \
	else \
		sudo gpg -k; \
		sudo gpg --no-default-keyring --keyring /usr/share/keyrings/k6-archive-keyring.gpg \
			--keyserver hkp://keyserver.ubuntu.com:80 --recv-keys C5AD17C747E3415A3642D57D77C6C491D6AC1D69; \
		echo "deb [signed-by=/usr/share/keyrings/k6-archive-keyring.gpg] https://dl.k6.io/deb stable main" \
			| sudo tee /etc/apt/sources.list.d/k6.list; \
		sudo apt-get update && sudo apt-get install k6; \
	fi
	@echo "✅ K6 installed: $$(k6 version)"

# ── Tests standalone ─────────────────────────────────────────────────────────
smoke:
	@echo "💨 Running Smoke Test → $(BASE_URL)"
	@mkdir -p results
	k6 run --env BASE_URL=$(BASE_URL) --env ENV=$(ENV) tests/smoke.test.js

load:
	@echo "📈 Running Load Test → $(BASE_URL)"
	@mkdir -p results
	k6 run --env BASE_URL=$(BASE_URL) --env ENV=$(ENV) tests/load.test.js

stress:
	@echo "💥 Running Stress Test → $(BASE_URL)"
	@mkdir -p results
	k6 run --env BASE_URL=$(BASE_URL) --env ENV=$(ENV) tests/stress.test.js

spike:
	@echo "⚡ Running Spike Test → $(BASE_URL)"
	@mkdir -p results
	k6 run --env BASE_URL=$(BASE_URL) --env ENV=$(ENV) tests/spike.test.js

soak:
	@echo "🌊 Running Soak Test (~2h30) → $(BASE_URL)"
	@mkdir -p results
	k6 run --env BASE_URL=$(BASE_URL) --env ENV=$(ENV) tests/soak.test.js

# ── Docker ───────────────────────────────────────────────────────────────────
docker-up:
	@echo "🐳 Starting InfluxDB + Grafana..."
	docker compose up -d influxdb grafana
	@echo ""
	@echo "  ✅ Grafana    → http://localhost:3000 (admin / admin)"
	@echo "  ✅ InfluxDB   → http://localhost:8086"
	@echo ""
	@echo "  📌 Import dashboard : Grafana → + → Import → Upload k6-dashboard.json"

docker-down:
	@echo "🛑 Stopping containers..."
	docker compose down

docker-smoke:
	@echo "💨 Running Smoke Test with Grafana export..."
	docker compose run --rm \
		-e BASE_URL=$(BASE_URL) \
		k6 run --out influxdb=http://influxdb:8086/k6 /tests/smoke.test.js

docker-load:
	@echo "📈 Running Load Test with Grafana export..."
	docker compose run --rm \
		-e BASE_URL=$(BASE_URL) \
		k6 run --out influxdb=http://influxdb:8086/k6 /tests/load.test.js

# ── Nettoyage ────────────────────────────────────────────────────────────────
clean:
	@echo "🧹 Cleaning results..."
	rm -rf results/*.html results/*.json results/*.csv
	@echo "✅ Results cleaned"
