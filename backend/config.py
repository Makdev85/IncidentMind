from pathlib import Path

from pydantic import Field, SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict
from sqlalchemy import URL


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=Path(__file__).with_name(".env"),
        extra="ignore",
        hide_input_in_errors=True,
    )
    postgres_host: str
    postgres_port: int = Field(ge=1, le=65535)
    postgres_db: str
    postgres_user: str
    postgres_password: SecretStr
    ollama_api_url: str = "http://127.0.0.1:11434"
    ollama_model: str = "qwen3:1.7b"
    hindsight_api_url: str = "http://localhost:8888"
    hindsight_api_key: SecretStr = SecretStr("")
    hindsight_bank: str = "incidentmind"
    hindsight_retain_timeout: int = Field(default=90, gt=0)

    @property
    def database_url(self):
        return URL.create(
            "postgresql+psycopg",
            username=self.postgres_user,
            password=self.postgres_password.get_secret_value(),
            host=self.postgres_host,
            port=self.postgres_port,
            database=self.postgres_db,
        )


settings = Settings()
