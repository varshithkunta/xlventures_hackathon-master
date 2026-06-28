"""
Application configuration loaded from environment variables.
"""

import os
from pathlib import Path

from dotenv import load_dotenv

# Load .env file
load_dotenv()


class Settings:
    """Application settings from environment variables."""

    # ── API Keys ───────────────────────────────────────────────────────────
    GROK_API_KEY: str = os.getenv("GROK_API_KEY", os.getenv("XAI_API_KEY", os.getenv("OPENAI_API_KEY", "")))
    SERPAPI_KEY: str = os.getenv("SERPAPI_KEY", "")
    CLEARBIT_KEY: str = os.getenv("CLEARBIT_KEY", "")
    HUNTER_KEY: str = os.getenv("HUNTER_KEY", "")

    # ── LLM Settings ──────────────────────────────────────────────────────
    LLM_MODEL: str = os.getenv("LLM_MODEL", "grok-2-1212")
    LLM_BASE_URL: str = os.getenv("LLM_BASE_URL", "https://api.x.ai/v1")
    LLM_TEMPERATURE: float = float(os.getenv("LLM_TEMPERATURE", "0.7"))

    # ── Server Settings ───────────────────────────────────────────────────
    HOST: str = os.getenv("HOST", "0.0.0.0")
    PORT: int = int(os.getenv("PORT", "8000"))
    DEBUG: bool = os.getenv("DEBUG", "true").lower() == "true"

    # ── Database ──────────────────────────────────────────────────────────
    DB_PATH: Path = Path(os.getenv("DB_PATH", str(Path(__file__).parent.parent.parent / "data" / "platform.db")))

    # ── Server Environment ─────────────────────────────────────────────────
    ENVIRONMENT: str = os.getenv("ENVIRONMENT", "development")

    # Comma-separated list of allowed frontend origins (production only).
    # In development, CORS is unrestricted ("*").
    ALLOWED_ORIGINS: str = os.getenv(
        "ALLOWED_ORIGINS", "http://localhost:8501,http://localhost:5173"
    )

    # ── Frontend ──────────────────────────────────────────────────────────
    BACKEND_URL: str = os.getenv("BACKEND_URL", "http://localhost:8000")

    # ── Mock Data ─────────────────────────────────────────────────────────
    USE_MOCK_DATA: bool = os.getenv("USE_MOCK_DATA", "true").lower() == "true"
    MOCK_DATA_DIR: Path = Path(os.getenv("MOCK_DATA_DIR", str(Path(__file__).parent.parent.parent / "data")))

    @property
    def has_grok(self) -> bool:
        return bool(self.GROK_API_KEY)

    @property
    def has_openai(self) -> bool:
        return self.has_grok

    @property
    def has_serpapi(self) -> bool:
        return bool(self.SERPAPI_KEY)

    @property
    def has_clearbit(self) -> bool:
        return bool(self.CLEARBIT_KEY)

    @property
    def has_hunter(self) -> bool:
        return bool(self.HUNTER_KEY)

    @property
    def cors_origins(self) -> list[str]:
        """Return allowed CORS origins.

        In *development* mode the wildcard ``"*"`` is returned so that any
        local frontend can reach the API without configuration.
        In *production* mode only the origins listed in ``ALLOWED_ORIGINS``
        (comma-separated) are permitted.
        """
        if self.ENVIRONMENT.lower() == "development":
            return ["*"]
        return [
            origin.strip()
            for origin in self.ALLOWED_ORIGINS.split(",")
            if origin.strip()
        ]


settings = Settings()
