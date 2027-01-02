
from pydantic_settings import BaseSettings, SettingsConfigDict
from pydantic import field_validator, model_validator
from typing import Optional, Union, List
from dotenv import dotenv_values
from pathlib import Path
import json
import os

PLACEHOLDER_KEY_TOKENS = {
    "",
    "your_groq_api_key",
    "your-groq-api-key",
    "your_api_key",
    "changeme",
    "replace_me",
    "placeholder",
}


def is_valid_api_key(value: Optional[str]) -> bool:
    if not value:
        return False

    cleaned = value.strip()

    if not cleaned:
        return False

    lowered = cleaned.lower()

    if lowered in PLACEHOLDER_KEY_TOKENS or lowered.startswith("your_"):
        return False

    return True


_ENV_PATH = Path(__file__).resolve().parents[2] / ".env"
_ENV_MTIME: Optional[float] = (
    _ENV_PATH.stat().st_mtime if _ENV_PATH.is_file() else None
)


class Settings(BaseSettings):

    model_config = SettingsConfigDict(
        env_file=str(_ENV_PATH),
        env_file_encoding="utf-8",
        case_sensitive=True,
        extra="ignore"
    )

    APP_NAME: str = "InterviewPrep AI - AI Microservice"
    APP_VERSION: str = "1.0.0"
    ENVIRONMENT: str = "development"

    # Internal authentication between Spring Boot and FastAPI
    AI_SERVICE_SECRET: Optional[str] = None

    PORT: int = 8000
    HOST: str = "0.0.0.0"

    # AI Provider configuration
    AI_PROVIDER: str = "groq"
    DEMO_MODE: bool = False

    # Groq API Settings
    GROQ_API_KEY: Optional[str] = None
    GROQ_MODEL: str = "openai/gpt-oss-120b"
    GROQ_BASE_URL: str = "https://api.groq.com/openai/v1"
    GROQ_TIMEOUT_SECONDS: float = 35.0

    # Google Gemini Settings
    GEMINI_API_KEY: Optional[str] = None
    GEMINI_MODEL: str = "gemini-1.5-flash"

    # Optional Plagiarism / Search Provider
    PLAGIARISM_PROVIDER: str = "none"
    SERPER_API_KEY: Optional[str] = None
    TAVILY_API_KEY: Optional[str] = None
    GOOGLE_CSE_API_KEY: Optional[str] = None
    GOOGLE_CSE_CX: Optional[str] = None
    PLAGIARISM_TIMEOUT_SECONDS: float = 10.0

    # CORS
    CORS_ORIGINS: Union[List[str], str] = [
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:8080",
        "http://127.0.0.1:8080"
    ]

    DEBUG: bool = False

    @field_validator("CORS_ORIGINS", mode="before")
    def assemble_cors_origins(cls, v: Union[str, List[str]]) -> List[str]:

        if isinstance(v, str):
            v = v.strip()

            if v.startswith("[") and v.endswith("]"):
                try:
                    return json.loads(v)
                except Exception:
                    pass

            return [i.strip() for i in v.split(",") if i.strip()]

        return v

    @model_validator(mode="after")
    def validate_configuration(self) -> "Settings":

        env = (self.ENVIRONMENT or "").lower().strip()
        provider = (self.AI_PROVIDER or "").lower().strip()

        # Internal service authentication is mandatory in production
        if env == "production":
            if (
                not self.AI_SERVICE_SECRET
                or len(self.AI_SERVICE_SECRET.strip()) < 32
            ):
                raise ValueError(
                    "AI_SERVICE_SECRET must be configured "
                    "with at least 32 characters in production."
                )

        if provider not in {"groq", "gemini", "mock"}:
            raise ValueError(
                f"Unknown AI_PROVIDER '{self.AI_PROVIDER}'. "
                "Supported providers: 'groq', 'gemini', 'mock'."
            )

        # Production requires a live AI provider
        if env == "production":

            if provider == "mock":
                raise ValueError(
                    "Production configuration error: "
                    "AI_PROVIDER cannot be 'mock' in production. "
                    "A live AI provider is required."
                )

            if self.DEMO_MODE:
                raise ValueError(
                    "Production configuration error: "
                    "DEMO_MODE cannot be enabled in production."
                )

            if provider == "groq" and not is_valid_api_key(
                self.GROQ_API_KEY
            ):
                raise ValueError(
                    "GROQ_API_KEY is missing or invalid "
                    "for production deployment."
                )

        # Gemini validation
        if provider == "gemini":
            if not self.GEMINI_API_KEY or not self.GEMINI_API_KEY.strip():
                raise ValueError(
                    "GEMINI_API_KEY is required when "
                    "AI_PROVIDER is set to 'gemini'."
                )

        # Mock mode is restricted to development/testing
        if provider == "mock":

            allowed_envs = {
                "development",
                "dev",
                "test",
                "testing",
                "local"
            }

            if env not in allowed_envs:
                raise ValueError(
                    "Mock AI provider is an explicit development/testing "
                    f"choice and cannot be used in environment "
                    f"'{self.ENVIRONMENT}'."
                )

        return self

    def refresh_from_dotenv_if_needed(self) -> None:

        """Re-read ai-service/.env if credentials or provider changed."""

        global _ENV_MTIME

        if os.environ.get("PYTEST_CURRENT_TEST"):
            return

        if not _ENV_PATH.is_file():
            return

        current_mtime = _ENV_PATH.stat().st_mtime

        if (
            is_valid_api_key(self.GROQ_API_KEY)
            and _ENV_MTIME == current_mtime
        ):
            return

        _ENV_MTIME = current_mtime

        values = dotenv_values(_ENV_PATH)

        file_provider = (values.get("AI_PROVIDER") or "").strip()

        if file_provider and file_provider.lower() in {
            "groq", "gemini", "mock"
        }:
            self.AI_PROVIDER = file_provider

        if "DEMO_MODE" in values and values["DEMO_MODE"] is not None:
            self.DEMO_MODE = (
                str(values["DEMO_MODE"]).strip().lower()
                in {"1", "true", "yes"}
            )

        file_groq_key = values.get("GROQ_API_KEY")

        if file_groq_key is not None:
            self.GROQ_API_KEY = file_groq_key.strip()

        file_groq_model = (values.get("GROQ_MODEL") or "").strip()

        if file_groq_model:
            self.GROQ_MODEL = file_groq_model

    def get_configuration_error(self) -> Optional[str]:

        self.refresh_from_dotenv_if_needed()

        provider = (self.AI_PROVIDER or "").lower().strip()

        if provider == "groq" and not is_valid_api_key(
            self.GROQ_API_KEY
        ):
            return "GROQ_API_KEY is missing in your ai-service/.env file."

        if provider == "gemini" and not is_valid_api_key(
            self.GEMINI_API_KEY
        ):
            return "GEMINI_API_KEY is missing in your ai-service/.env file."

        return None

    def active_model_name(self) -> str:

        provider = (self.AI_PROVIDER or "").lower().strip()

        if provider == "groq":
            return self.GROQ_MODEL

        if provider == "gemini":
            return self.GEMINI_MODEL

        return "rule-based-mock"


settings = Settings()
