"""
FastAPI dependencies. The @lru_cache on each factory makes every
Depends(...) call in a router return the *same* instance, which matters
a lot for get_recommendation_service(): it loads CLIP, DINO and YOLO,
and you do not want that happening again on every request.
"""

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
    Loads CLIP + DINO + YOLO the first time it's called, then reuses
    that instance for every later request. Because it's only built on
    first use (not at import time), the rest of the API stays usable
    even before model weights are in place — you'll just get an error
    the first time POST /reviews/{id}/analyze actually runs.
    """
    return RecommendationService()
