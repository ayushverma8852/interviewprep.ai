import os
import time
from typing import Any, Dict, Optional
import httpx
from fastapi import APIRouter, Query
from fastapi.responses import JSONResponse
from app.config.settings import settings

router = APIRouter(tags=["Health"])

START_TIME = time.time()
_CONNECTIVITY_CACHE_TTL_SECONDS = 15.0
_probe_cache: Dict[str, Any] = {
    "timestamp": 0.0,
    "provider": None,
    "status_code": None,
    "payload": None,
}


@router.get("/health")
async def health_check():
    """Liveness check confirming the FastAPI process is running."""
    uptime_seconds = int(time.time() - START_TIME)
    return {
        "status": "UP",
        "processHealthy": True,
        "service": settings.APP_NAME,
        "version": settings.APP_VERSION,
        "environment": settings.ENVIRONMENT,
        "uptimeSeconds": uptime_seconds,
    }


def _build_readiness_payload(
    *,
    status: str,
    health_state: str,
    ready: bool,
    provider: str,
    model: str,
    configured: bool,
    connectivity_checked: bool,
    reachable: Optional[bool],
    config_error: Optional[str],
) -> Dict[str, Any]:
    return {
        "status": status,
        "healthState": health_state,
        "processStatus": "UP",
        "ready": ready,
        "provider": provider,
        "model": model,
        "configured": configured,
        "connectivityChecked": connectivity_checked,
        "reachable": reachable,
        "configError": config_error,
    }


async def _probe_provider_connectivity(provider: str, model: str) -> tuple[int, Dict[str, Any]]:
    if provider == "groq":
        probe_url = f"{settings.GROQ_BASE_URL.rstrip('/')}/models"
        headers = {"Authorization": f"Bearer {settings.GROQ_API_KEY.strip()}"}
        try:
            async with httpx.AsyncClient(timeout=5.0) as cli:
                res = await cli.get(probe_url, headers=headers)
            if res.status_code == 200:
                return 200, _build_readiness_payload(
                    status="READY",
                    health_state="READY",
                    ready=True,
                    provider=provider,
                    model=model,
                    configured=True,
                    connectivity_checked=True,
                    reachable=True,
                    config_error=None,
                )
            if res.status_code == 401:
                err_msg = "Invalid GROQ_API_KEY: Groq API authentication failed (HTTP 401)."
            elif res.status_code == 403:
                err_msg = "Groq API access forbidden (HTTP 403): verify key permissions or account status."
            else:
                err_msg = f"Groq API readiness probe returned HTTP {res.status_code}."
            return 503, _build_readiness_payload(
                status="NOT_READY",
                health_state="DEGRADED",
                ready=False,
                provider=provider,
                model=model,
                configured=True,
                connectivity_checked=True,
                reachable=False,
                config_error=err_msg,
            )
        except httpx.TimeoutException:
            return 503, _build_readiness_payload(
                status="NOT_READY",
                health_state="DEGRADED",
                ready=False,
                provider=provider,
                model=model,
                configured=True,
                connectivity_checked=True,
                reachable=False,
                config_error="Groq API connectivity check timed out.",
            )
        except Exception as exc:
            return 503, _build_readiness_payload(
                status="NOT_READY",
                health_state="DEGRADED",
                ready=False,
                provider=provider,
                model=model,
                configured=True,
                connectivity_checked=True,
                reachable=False,
                config_error=f"Groq API unreachable: {exc.__class__.__name__}",
            )

    if provider == "gemini":
        probe_url = f"https://generativelanguage.googleapis.com/v1beta/models?key={settings.GEMINI_API_KEY.strip()}"
        try:
            async with httpx.AsyncClient(timeout=5.0) as cli:
                res = await cli.get(probe_url)
            if res.status_code == 200:
                return 200, _build_readiness_payload(
                    status="READY",
                    health_state="READY",
                    ready=True,
                    provider=provider,
                    model=model,
                    configured=True,
                    connectivity_checked=True,
                    reachable=True,
                    config_error=None,
                )
            err_msg = (
                "Invalid GEMINI_API_KEY: Gemini API authentication failed."
                if res.status_code in (400, 401, 403)
                else f"Gemini API readiness probe returned HTTP {res.status_code}."
            )
            return 503, _build_readiness_payload(
                status="NOT_READY",
                health_state="DEGRADED",
                ready=False,
                provider=provider,
                model=model,
                configured=True,
                connectivity_checked=True,
                reachable=False,
                config_error=err_msg,
            )
        except httpx.TimeoutException:
            return 503, _build_readiness_payload(
                status="NOT_READY",
                health_state="DEGRADED",
                ready=False,
                provider=provider,
                model=model,
                configured=True,
                connectivity_checked=True,
                reachable=False,
                config_error="Gemini API connectivity check timed out.",
            )
        except Exception as exc:
            return 503, _build_readiness_payload(
                status="NOT_READY",
                health_state="DEGRADED",
                ready=False,
                provider=provider,
                model=model,
                configured=True,
                connectivity_checked=True,
                reachable=False,
                config_error=f"Gemini API unreachable: {exc.__class__.__name__}",
            )

    return 200, _build_readiness_payload(
        status="READY",
        health_state="READY",
        ready=True,
        provider=provider,
        model=model,
        configured=True,
        connectivity_checked=True,
        reachable=True,
        config_error=None,
    )


@router.get("/ready")
async def readiness_check(
    check_connectivity: bool = Query(
        default=False,
        description="When true, performs a live connectivity check against the configured AI provider API.",
    )
):
    """
    Readiness check distinguishing AI service process health, provider configuration,
    and actual upstream provider connectivity without exposing secrets.
    """
    provider = (settings.AI_PROVIDER or "").lower().strip()
    model = settings.active_model_name()
    config_error = settings.get_configuration_error()

    if config_error:
        return JSONResponse(
            status_code=503,
            content=_build_readiness_payload(
                status="NOT_READY",
                health_state="UNAVAILABLE",
                ready=False,
                provider=provider,
                model=model,
                configured=False,
                connectivity_checked=False,
                reachable=False,
                config_error=config_error,
            ),
        )

    if not check_connectivity:
        return _build_readiness_payload(
            status="READY",
            health_state="READY" if provider == "mock" else "DEGRADED",
            ready=True,
            provider=provider,
            model=model,
            configured=True,
            connectivity_checked=False,
            reachable=True if provider == "mock" else None,
            config_error=None,
        )

    use_cache = not bool(os.environ.get("PYTEST_CURRENT_TEST"))
    now = time.monotonic()
    if (
        use_cache
        and _probe_cache["payload"] is not None
        and _probe_cache["provider"] == provider
        and (now - _probe_cache["timestamp"]) < _CONNECTIVITY_CACHE_TTL_SECONDS
    ):
        status_code = _probe_cache["status_code"]
        payload = _probe_cache["payload"]
        return payload if status_code == 200 else JSONResponse(status_code=status_code, content=payload)

    status_code, payload = await _probe_provider_connectivity(provider, model)
    if use_cache:
        _probe_cache["timestamp"] = now
        _probe_cache["provider"] = provider
        _probe_cache["status_code"] = status_code
        _probe_cache["payload"] = payload

    return payload if status_code == 200 else JSONResponse(status_code=status_code, content=payload)
