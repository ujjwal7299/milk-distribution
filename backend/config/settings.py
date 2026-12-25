from functools import lru_cache
from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    app_env: str = "development"
    app_url: str = "http://localhost:8080"
    jwt_secret: str
    jwt_ttl: int = 86400
    mongodb_uri: str
    mongodb_database: str = "milk_supplier_management"
    cors_allowed_origins: str = "http://localhost:4200"
    cookie_secure: bool = False
    cookie_samesite: str = "lax"
    brevo_api_key: str = ""
    brevo_sender_email: str = ""
    brevo_sender_name: str = "Milk Supplier"
    password_reset_ttl_seconds: int = 900
    password_reset_cooldown_seconds: int = 60
    admin_email: str = ""
    upi_id: str = ""
    upi_payee_name: str = "PureDairy"
    plan_amount: int = Field(ge=1)
    plan_days: int = Field(ge=1)
    trial_days: int = Field(default=3, ge=0)
    cron_secret: str = ""

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    @property
    def allowed_origins(self) -> list[str]:
        return [origin.strip() for origin in self.cors_allowed_origins.split(",") if origin.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()
