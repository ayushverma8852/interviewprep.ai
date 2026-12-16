# InterviewPrep AI – AI-Powered Personalized Interview Preparation System

![Java](https://img.shields.io/badge/Java-21-orange?logo=openjdk)
![Spring Boot](https://img.shields.io/badge/Spring%20Boot-3.3.5-brightgreen?logo=springboot)
![Python](https://img.shields.io/badge/Python-3.11%2B-blue?logo=python)
![FastAPI](https://img.shields.io/badge/FastAPI-0.115-teal?logo=fastapi)
![React](https://img.shields.io/badge/React-18-blue?logo=react)
![Vite](https://img.shields.io/badge/Vite-6-purple?logo=vite)
![MySQL](https://img.shields.io/badge/MySQL-8.0%2B-blue?logo=mysql)
![TailwindCSS](https://img.shields.io/badge/TailwindCSS-3.4-38B2AC?logo=tailwindcss)

**InterviewPrep AI** is a full-stack technical interview preparation platform consisting of a React/Vite frontend, a Java 21 Spring Boot REST API secured with stateless JWT authentication, a Python FastAPI AI microservice for question generation and 5-pillar answer evaluation, and a MySQL 8+ database managed by Flyway migrations.

---

## 1. Project Architecture

```text
ai--power-platefrom-github/
├── frontend/                   # React 18 + Vite 6 + Tailwind CSS + Axios + Recharts
│   ├── src/
│   │   ├── components/         # Layout (Sidebar, TopNavbar, DashboardLayout) & common UI primitives
│   │   ├── context/            # AuthContext, InterviewContext
│   │   ├── pages/              # Dashboard, StartInterview, InterviewSession, Evaluation,
│   │   │                       # History, Performance, Resources, Profile, Settings, Login, Signup
│   │   ├── services/           # api.js, authService.js, interviewService.js,
│   │   │                       # evaluationService.js, historyService.js, aiService.js
│   │   └── test/               # Vitest + React Testing Library test suite
│   ├── Dockerfile              # Multi-stage Node 20 -> Nginx Alpine build
│   ├── nginx.conf              # SPA routing + security response headers
│   └── vercel.json             # Vercel SPA rewrites + security headers
│
├── backend/                    # Java 21 + Spring Boot 3.3.5 + Spring Security + JJWT 0.12.6
│   ├── src/main/java/com/interviewprep/
│   │   ├── config/             # SecurityConfig, WebClientConfig, DevDataSeeder (@Profile("dev"))
│   │   ├── controller/         # AuthController, InterviewController, EvaluationController,
│   │   │                       # PerformanceController, HealthController
│   │   ├── dto/                # Validated request/response & paged DTOs
│   │   ├── entity/             # User, Interview, InterviewQuestion, InterviewAnswer, Evaluation
│   │   ├── exception/          # GlobalExceptionHandler & standardized ErrorResponse
│   │   ├── repository/         # Spring Data JPA repositories with @EntityGraph & aggregate queries
│   │   ├── security/           # JwtTokenProvider, JwtAuthenticationFilter, UserPrincipal, CustomUserDetailsService
│   │   └── service/            # AuthService, InterviewService, EvaluationService, PerformanceService, AiServiceClient
│   ├── src/main/resources/
│   │   ├── application.properties        # Default MySQL + Flyway config (Port 8080)
│   │   ├── application-dev.properties    # H2 in-memory standalone dev profile (Port 8081)
│   │   ├── application-prod.properties   # Production MySQL + Flyway config
│   │   └── db/migration/                 # V1..V4 Flyway versioned SQL migrations
│   └── Dockerfile              # Multi-stage Maven + Eclipse Temurin 21 JRE image
│
├── ai-service/                 # Python FastAPI AI Microservice (Port 8000)
│   ├── app/
│   │   ├── config/             # Pydantic BaseSettings & provider configuration
│   │   ├── models/             # Pydantic v2 request/response schemas
│   │   ├── routes/             # /health, /ready, /api/v1/questions/generate,
│   │   │                       # /api/v1/evaluation/evaluate, /api/v1/recommendations/analyze
│   │   └── services/           # GroqAIProvider, GeminiAIProvider, MockAIProvider, 5-pillar rubric engine
│   ├── tests/                  # Pytest unit & API contract tests
│   └── Dockerfile              # Python 3.11-slim Uvicorn runtime
│
├── database/
│   ├── schema.sql              # Reference DDL synchronized with Flyway V1-V4
│   └── README.md
├── docker-compose.yml          # MySQL 8 + ai-service + backend + frontend orchestration
├── render.yaml                 # Render deployment blueprint
├── run-all.ps1                 # Windows PowerShell local launcher
├── start-all.bat               # Windows batch local launcher
└── .env.example                # Root Docker/environment template (placeholders only)
```

---

## 2. Technology Stack & Service Ports

| Layer | Technology | Default Port |
| :--- | :--- | :--- |
| **Frontend SPA** | React 18.3, Vite 6, Tailwind CSS 3.4, Axios, Recharts, Lucide React | `5173` (Nginx `80` in Docker) |
| **Backend API** | Java 21, Spring Boot 3.3.5, Spring Security, JJWT 0.12.6, Spring Data JPA | `8080` (`8081` with `--spring.profiles.active=dev`) |
| **AI Microservice** | Python 3.11+, FastAPI, Uvicorn, Pydantic v2, HTTPX (`groq` / `gemini` / dev `mock`) | `8000` |
| **Database** | MySQL 8.0+ with Flyway (`V1`–`V4`), H2 in-memory for `dev` & JUnit tests | `3306` |

---

## 3. Environment Variable Setup

Never commit real `.env` files, API keys, database passwords, or JWT secrets. Templates with placeholder values are provided at:
- [.env.example](.env.example) (root / Docker Compose)
- [backend/.env.example](backend/.env.example)
- [ai-service/.env.example](ai-service/.env.example)
- [frontend/.env.example](frontend/.env.example)

Required variables:
- `JWT_SECRET`: Required signing key (**at least 32 characters**, non-placeholder). Backend and launcher scripts fail immediately if missing or insecure.
- `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD`, `MYSQL_ROOT_PASSWORD`: MySQL 8+ connection credentials (required for default/prod profiles and Docker Compose).
- `AI_PROVIDER`: `groq` (recommended live provider), `gemini`, or `mock` (allowed only in `development`/`test`/`local` environments; blocked in `production`).
- `GROQ_API_KEY` / `GEMINI_API_KEY`: Required server-side inside `ai-service/.env` or container env; never exposed to the browser.
- `VITE_API_BASE_URL`: Backend URL consumed by Vite build (e.g. `http://localhost:8080` or `http://localhost:8081` in local `dev` mode).

---

## 4. Database Setup (MySQL & Flyway)

Spring Boot runs Flyway migrations automatically on startup (`spring.flyway.enabled=true`):
- `V1__initial_schema.sql`: Core `users`, `interviews`, `interview_questions`, `interview_answers`, and `evaluations` tables.
- `V2__unique_constraints_and_user_profile.sql`: Unique constraints per question answer/evaluation and extended candidate profile columns.
- `V3__performance_indexes.sql`: Query optimization indexes.
- `V4__disable_seeded_demo_user.sql`: Adds `users.enabled` (`DEFAULT TRUE`) and disables the V1-seeded demo credentials in MySQL/production without deleting user data.

Create an empty database in MySQL 8+ and let Flyway apply `V1`–`V4` automatically:
```sql
CREATE DATABASE IF NOT EXISTS interviewprep_ai CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
```
*(In local `dev` profile `--spring.profiles.active=dev`, H2 runs in-memory on port `8081` and `DevDataSeeder` seeds a local-only demo user.)*

---

## 5. Local Development Setup

### Option A: PowerShell One-Click Launcher (Windows PowerShell 5.1)
`run-all.ps1` checks MySQL80 (`localhost:3307`), generates a secure ephemeral `JWT_SECRET` at runtime, prompts securely for `DB_PASSWORD` (unless `-DevH2` is passed), configures `APP_CORS_ALLOWED_ORIGINS` (`localhost:5173` and `localhost:5174`), prevents duplicate port launches, and streams logs:
```powershell
powershell -ExecutionPolicy Bypass -File .\run-all.ps1
# Or H2 in-memory development mode without MySQL:
powershell -ExecutionPolicy Bypass -File .\run-all.ps1 -DevH2
```

### Option B: Run Services Individually
1. **AI Microservice (`http://127.0.0.1:8000`)**
   ```powershell
   cd ai-service
   pip install -r requirements.txt
   python -m uvicorn app.main:app --host 127.0.0.1 --port 8000
   ```
2. **Spring Boot Backend (`http://localhost:8080` MySQL or `http://localhost:8081` H2 `dev`)**
   ```powershell
   cd backend
   $env:JWT_SECRET = "<32+-char-random-secret>"
   # With MySQL:
   $env:DB_PASSWORD = "<mysql-password>"
   .\mvnw.cmd spring-boot:run
   # Or standalone H2 dev profile:
   .\mvnw.cmd spring-boot:run "-Dspring-boot.run.profiles=dev"
   ```
3. **React Frontend (`http://localhost:5173`)**
   ```powershell
   cd frontend
   npm ci
   npm run dev
   ```

---

## 6. Health & AI Readiness Endpoints

- **AI Service Liveness:** `GET http://localhost:8000/health` (`status: "UP"`, process health only).
- **AI Service Readiness:** `GET http://localhost:8000/ready?check_connectivity=true` (verifies provider configuration **and** performs an upstream HTTP check against Groq/Gemini, returning `READY`, `DEGRADED`, or `UNAVAILABLE` without exposing secrets).
- **Backend Health & Aggregated AI Diagnostics:** `GET /api/health` and `GET /api/ready` (`aiService.status` reports `READY`, `DEGRADED`, or `UNAVAILABLE`).

---

## 7. Automated Tests & Build Commands

- **Backend JUnit Tests (H2 suite + optional MySQL schema test):**
  ```powershell
  cd backend
  .\mvnw.cmd test "-Dtest=*Tests"
  # Full suite including MySQL Flyway validation (requires local MySQL on port 3306):
  .\mvnw.cmd test
  ```
- **AI Service Pytest Suite:**
  ```powershell
  cd ai-service
  python -m pytest -v
  ```
- **Frontend Tests & Production Build:**
  ```powershell
  cd frontend
  npm ci
  npm test
  npm run build
  ```

---

## 8. Docker & Deployment

### Docker Compose (Local Full-Stack Containers)
1. Copy `.env.example` to `.env` and fill in strong `MYSQL_ROOT_PASSWORD`, `DB_USER`, `DB_PASSWORD`, `JWT_SECRET`, and `GROQ_API_KEY`.
2. Build and launch all 4 containers:
   ```bash
   docker compose up --build -d
   ```
   Services will be exposed on `http://localhost:5173` (frontend), `http://localhost:8080` (backend), and `127.0.0.1:8000` (AI microservice). MySQL persists data in the `mysql_data` volume and Flyway initializes/migrates `V1`–`V4` automatically.

### Cloud Deployment (`render.yaml` / Static Hosting)
- `render.yaml` defines `interviewprep-ai-service` (Python web service with `ENVIRONMENT=production`, `AI_PROVIDER=groq`, `DEMO_MODE=false`), `interviewprep-backend` (Docker Spring Boot with `SPRING_PROFILES_ACTIVE=prod` and auto-generated `JWT_SECRET`), and `interviewprep-frontend` (static Vite build using `VITE_API_BASE_URL`).
- Set `DB_HOST`, `DB_USER`, `DB_PASSWORD`, `GROQ_API_KEY`, and `VITE_API_BASE_URL` in your hosting provider's secret manager before deploying.

---

## 9. Distributable ZIP / Project Packaging Rules

When creating a clean archive for submission or deployment, **never** include real environment files or generated caches:
- **Exclude:** `.git/`, `node_modules/`, `target/`, `venv/`, `.venv/`, `__pycache__/`, `.pytest_cache/`, `frontend/dist/`, `build/`, `*.log`, `*.zip`, `.env`, `ai-service/.env`, `backend/.env`, `frontend/.env.local`, `frontend/.env.*.local`.
- **Include:** Source code (`frontend/src/`, `backend/src/`, `ai-service/app/`, `ai-service/tests/`), Flyway migrations (`backend/src/main/resources/db/migration/`), `database/`, `Dockerfile`s & `.dockerignore`s, `docker-compose.yml`, `render.yaml`, `run-all.ps1`, `start-all.bat`, `README.md`, and `.env.example` templates only.

Using Git ensures only clean tracked files (excluding ignored secrets/artifacts) are packaged:
```bash
git archive --format=zip --output=interviewprep-ai-clean.zip HEAD
```
