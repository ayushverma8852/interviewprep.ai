import logging
from contextlib import asynccontextmanager
import secrets
from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
from fastapi.middleware.cors import CORSMiddleware
from app.config.settings import settings
from app.routes import health_router, questions_router, evaluation_router, recommendations_router, mcq_router, analysis_router

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s - %(name)s - %(levelname)s - %(message)s"
)
logger = logging.getLogger("ai_service")


@asynccontextmanager
async def lifespan(app: FastAPI):
    logger.info("==================================================")
    logger.info("InterviewPrep AI Microservice Starting Up")
    logger.info("Environment: %s", settings.ENVIRONMENT)
    logger.info("AI Provider: %s", settings.AI_PROVIDER)
    logger.info("Active Model: %s", settings.active_model_name())
    logger.info("Demo Mode: %s", settings.DEMO_MODE)
    logger.info("==================================================")

    from app.services.ai_provider import get_ai_provider, AIProviderConfigurationError

    try:
        provider = get_ai_provider()
        logger.info("AI provider initialized and validated: %s", provider.__class__.__name__)
    except AIProviderConfigurationError as e:
        if (settings.ENVIRONMENT or "").lower().strip() == "production":
            logger.error("Startup validation failed for AI provider in production: %s", e)
            raise RuntimeError(f"AI Provider configuration failed validation at startup: {e}") from e
        logger.warning("AI service started without valid API key: %s", e)
    except Exception as e:
        logger.error("Startup validation failed for AI provider: %s", e)
        raise RuntimeError(f"AI Provider configuration failed validation at startup: {e}") from e

    yield
    logger.info("InterviewPrep AI Microservice Shutting Down...")


is_production = (settings.ENVIRONMENT or "").lower().strip() == "production"
expose_docs = settings.DEBUG or not is_production

app = FastAPI(
    title=settings.APP_NAME,
    version=settings.APP_VERSION,
    description="Dedicated AI Microservice for InterviewPrep AI: Questions Generation and Technical Evaluation Engine",
    docs_url="/docs" if expose_docs else None,
    redoc_url="/redoc" if expose_docs else None,
    openapi_url="/openapi.json" if expose_docs else None,
    lifespan=lifespan
)

@app.middleware("http")
async def internal_service_auth(request: Request, call_next):
    """
    Authenticate requests between Spring Boot and FastAPI.
    """

    path = request.url.path

    # Allow CORS preflight requests.
    if request.method == "OPTIONS":
        return await call_next(request)

    # Public liveness endpoint.
    if path == "/health":
        return await call_next(request)

    # Keep local launcher readiness checks working.
    # In production, only basic readiness is public.
    if path == "/ready":
        if not is_production:
            return await call_next(request)

        check = request.query_params.get(
            "check_connectivity", ""
        ).strip().lower()

        if check not in {"true", "1", "yes"}:
            return await call_next(request)

    # Documentation is available without authentication
    # only in development.
    if not is_production and path in {
        "/docs",
        "/redoc",
        "/openapi.json"
    }:
        return await call_next(request)

    expected_secret = (
        settings.AI_SERVICE_SECRET or ""
    ).strip()

    # Never allow protected requests without configuration.
    if not expected_secret:
        return JSONResponse(
            status_code=503,
            content={
                "detail": "Internal authentication is not configured."
            }
        )

    provided_secret = request.headers.get(
        "X-Internal-Service-Key", ""
    ).strip()

    # Constant-time secret comparison.
    if not provided_secret or not secrets.compare_digest(
        provided_secret, expected_secret
    ):
        return JSONResponse(
            status_code=401,
            content={
                "detail": "Unauthorized internal service request."
            }
        )

    return await call_next(request)

# CORS Middleware setup
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["Content-Type", "Authorization", "Accept", "X-Requested-With"],
)

# Include API Routers
app.include_router(health_router)
app.include_router(questions_router)
app.include_router(evaluation_router)
app.include_router(recommendations_router)
app.include_router(mcq_router)
app.include_router(analysis_router)


@app.get("/")
async def root():
    config_error = settings.get_configuration_error()
    return {
        "service": settings.APP_NAME,
        "version": settings.APP_VERSION,
        "status": "ONLINE",
        "endpoints": {
            "health": "/health",
            "generate_questions": "POST /api/v1/questions/generate",
            "generate_mcqs": "POST /api/v1/mcq/generate",
            "analyze_ai_content": "POST /api/v1/analysis/ai-content",
            "analyze_plagiarism": "POST /api/v1/analysis/plagiarism",
            "analyze_full": "POST /api/v1/analysis/full",
            "evaluate_answer": "POST /api/v1/evaluation/evaluate",
            "docs": "/docs",
            "openapi": "/openapi.json"
        },
        "provider": settings.AI_PROVIDER,
        "model": settings.active_model_name(),
        "configured": config_error is None,
        "configError": config_error,
        "demoMode": settings.DEMO_MODE
    }


if __name__ == "__main__":
    import uvicorn
    uvicorn.run("app.main:app", host=settings.HOST, port=settings.PORT, reload=settings.DEBUG)
