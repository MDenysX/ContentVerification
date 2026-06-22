from typing import Literal, Optional

from pydantic import Field

from .common import CamelModel
from .moderation import AnalysisResult

ReviewStatus = Literal["pending", "verified", "rejected"]


class Review(CamelModel):
    id: str
    author: str
    product: str  # free-text product name, as entered in ReviewUpload
    product_id: Optional[str] = None  # best-effort match against the catalog
    category: Optional[str] = None
    rating: int
    date: str  # YYYY-MM-DD
    text: str
    images: list[str] = Field(default_factory=list)
    status: ReviewStatus = "pending"
    verified: bool = True
    analysis: Optional[AnalysisResult] = None


class ReviewListResponse(CamelModel):
    items: list[Review]
    total: int
    page: int
    page_size: int


class ReviewImportResult(CamelModel):
    imported: int
    skipped: int
    errors: list[str] = Field(default_factory=list)
    items: list[Review]
