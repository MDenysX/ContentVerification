from pydantic import Field

from .common import CamelModel


class Product(CamelModel):
    id: str
    name: str
    category: str
    description: str
    images: list[str] = Field(default_factory=list)
    date: str  # YYYY-MM-DD


class ProductListResponse(CamelModel):
    items: list[Product]
    total: int
    page: int
    page_size: int


class ProductImportResult(CamelModel):
    imported: int
    skipped: int
    errors: list[str] = Field(default_factory=list)
    items: list[Product]
