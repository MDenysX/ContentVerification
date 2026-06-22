from functools import lru_cache

from config import settings
from storage import JSONRepository
from schemas.product import Product
from schemas.review import Review
from services.recommendation_service import RecommendationService


@lru_cache
def get_product_repo() -> JSONRepository:
    return JSONRepository(settings.products_file, Product)


@lru_cache
def get_review_repo() -> JSONRepository:
    return JSONRepository(settings.reviews_file, Review)


@lru_cache
def get_recommendation_service() -> RecommendationService:
    """
    Loads CLIP + DINO + YOLO the first time it's called
    
    """
    return RecommendationService()
