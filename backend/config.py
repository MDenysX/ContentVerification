"""
Central configuration. Everything is overridable via environment
variables (or a .env file) prefixed with APP_, e.g.:

    APP_YOLO_MODEL_PATH=models/best.pt
    APP_CORS_ORIGINS=["http://localhost:5173"]
"""

from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

BASE_DIR = Path(__file__).resolve().parent


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_prefix="APP_", extra="ignore")

    # --- storage -----------------------------------------------------
    data_dir: Path = BASE_DIR / "data"
    uploads_dir: Path = BASE_DIR / "uploads"

    # --- web -----------------------------------------------------------
    cors_origins: list[str] = [
        "http://localhost:5173",  # Vite default
        "http://localhost:3000",
    ]

    # --- ML models -----------------------------------------------------
    yolo_model_path: str = str(BASE_DIR / "models" / "best.pt")
    yolo_confidence: float = 0.25
    clip_model_name: str = "ViT-B/32"
    dino_model_name: str = "vit_base_patch14_dinov2.lvd142m"

    # NOTE: match/similarity thresholds (0.7, 0.75, 0.8 etc.) are currently
    # hardcoded inside clip_service.py / dino_service.py / text_analysis_
    # service.py / image_similarity_service.py rather than read from here.
    # Wire them to settings if you want to tune them without editing code.

    # --- derived paths ---------------------------------------------------
    @property
    def products_file(self) -> Path:
        return self.data_dir / "products.json"

    @property
    def reviews_file(self) -> Path:
        return self.data_dir / "reviews.json"

    @property
    def products_upload_dir(self) -> Path:
        return self.uploads_dir / "products"

    @property
    def reviews_upload_dir(self) -> Path:
        return self.uploads_dir / "reviews"

    @property
    def results_dir(self) -> Path:
        return self.uploads_dir / "results"

    def ensure_dirs(self) -> None:
        for d in (
            self.data_dir,
            self.uploads_dir,
            self.products_upload_dir,
            self.reviews_upload_dir,
            self.results_dir,
        ):
            d.mkdir(parents=True, exist_ok=True)


settings = Settings()
