import json
import uuid
from datetime import date as date_cls
from typing import Literal, Optional

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from starlette.concurrency import run_in_threadpool

from config import settings
from deps import get_product_repo, get_recommendation_service, get_review_repo
from schemas.moderation import AnalysisResult
from schemas.product import Product
from schemas.review import Review, ReviewImportResult, ReviewListResponse
from services.recommendation_service import RecommendationService
from storage import JSONRepository
from utils.dates import to_iso_date
from utils.images import save_upload, validate_image

router = APIRouter(prefix="/reviews", tags=["reviews"])


def _find_matching_product(product_name: str, products: list[Product]) -> Optional[Product]:
    """
    Reviews reference a product by free-text name — ReviewUpload.tsx has
    no product picker — so matching to the catalog is best-effort: exact
    case-insensitive match first, then a substring match either way.
    """
    name_lower = product_name.strip().lower()
    if not name_lower:
        return None
    for p in products:
        if p.name.lower() == name_lower:
            return p
    for p in products:
        if name_lower in p.name.lower() or p.name.lower() in name_lower:
            return p
    return None


@router.get("", response_model=ReviewListResponse)
def list_reviews(
    status: Optional[Literal["pending", "verified", "rejected"]] = None,
    sort_by: Literal["date", "rating", "status"] = "date",
    page: int = 1,
    page_size: int = 10,
    repo: JSONRepository = Depends(get_review_repo),
):
    items = repo.list()

    if status:
        items = [r for r in items if r.status == status]

    if sort_by == "rating":
        items.sort(key=lambda r: r.rating, reverse=True)
    elif sort_by == "status":
        items.sort(key=lambda r: r.status)
    else:
        items.sort(key=lambda r: r.date, reverse=True)

    total = len(items)
    start = (page - 1) * page_size
    page_items = items[start : start + page_size]

    return ReviewListResponse(items=page_items, total=total, page=page, page_size=page_size)


@router.get("/{review_id}", response_model=Review)
def get_review(review_id: str, repo: JSONRepository = Depends(get_review_repo)):
    review = repo.get(review_id)
    if not review:
        raise HTTPException(404, "Review not found")
    return review


@router.post("", response_model=Review, status_code=201)
async def create_review(
    author: str = Form(...),
    product: str = Form(...),
    category: str = Form(...),
    rating: int = Form(...),
    date: str = Form(...),
    text: str = Form(...),
    images: list[UploadFile] = File(default_factory=list),
    review_repo: JSONRepository = Depends(get_review_repo),
    product_repo: JSONRepository = Depends(get_product_repo),
):
    if not author.strip():
        raise HTTPException(400, "Вкажіть ім'я автора")
    if not product.strip():
        raise HTTPException(400, "Вкажіть назву товару")
    if not text.strip():
        raise HTTPException(400, "Введіть текст відгуку")
    if not (1 <= rating <= 5):
        raise HTTPException(400, "Рейтинг має бути від 1 до 5")

    image_urls = []
    for img in images:
        validate_image(img)
        image_urls.append(await save_upload(img, "reviews", settings.uploads_dir))

    matched = _find_matching_product(product, product_repo.list())

    review = Review(
        id=str(uuid.uuid4()),
        author=author.strip(),
        product=product.strip(),
        product_id=matched.id if matched else None,
        category=category or (matched.category if matched else None),
        rating=rating,
        date=to_iso_date(date),
        text=text.strip(),
        images=image_urls,
        status="pending",
        verified=True,
    )
    review_repo.create(review)
    return review


@router.post("/import", response_model=ReviewImportResult)
async def import_reviews(
    file: UploadFile = File(...),
    review_repo: JSONRepository = Depends(get_review_repo),
    product_repo: JSONRepository = Depends(get_product_repo),
):
    """
    Bulk import matching the format documented in ReviewUpload.tsx's
    EXAMPLE_JSON: a JSON array of {id?, author, product, rating, date,
    text}. No images, no category — those stay unset/best-effort matched.
    """
    if not (file.filename or "").endswith(".json"):
        raise HTTPException(400, "Файл повинен мати розширення .json")

    raw_bytes = await file.read()
    try:
        raw = json.loads(raw_bytes.decode("utf-8"))
    except (json.JSONDecodeError, UnicodeDecodeError) as exc:
        raise HTTPException(400, f"Помилка парсингу JSON: {exc}")

    raw_items = raw if isinstance(raw, list) else [raw]
    products = product_repo.list()
    existing_ids = {r.id for r in review_repo.list()}

    created: list[Review] = []
    errors: list[str] = []

    for idx, item in enumerate(raw_items):
        try:
            if not isinstance(item, dict):
                raise ValueError("expected a JSON object")

            author = str(item.get("author", "")).strip()
            product = str(item.get("product", "")).strip()
            text = str(item.get("text", "")).strip()
            if not author or not product or not text:
                raise ValueError("missing required field (author/product/text)")

            matched = _find_matching_product(product, products)

            # Accept optional images[] from the JSON (array of URLs).
            raw_images = item.get("images", [])
            image_urls = [
                str(u).strip() for u in (raw_images if isinstance(raw_images, list) else [])
                if str(u).strip().startswith(("http://", "https://"))
            ]

            new_id = str(item.get("id") or uuid.uuid4())
            if new_id in existing_ids:
                errors.append(f"item {idx}: id '{new_id}' вже існує — пропущено")
                continue

            created.append(
                Review(
                    id=new_id,
                    author=author,
                    product=product,
                    product_id=matched.id if matched else None,
                    category=matched.category if matched else None,
                    rating=int(item.get("rating", 3)),
                    date=to_iso_date(str(item.get("date", date_cls.today().isoformat()))),
                    text=text,
                    images=image_urls,
                    status="pending",
                    verified=True,
                )
            )
        except Exception as exc:  # noqa: BLE001 - want to keep importing the rest
            errors.append(f"item {idx}: {exc}")

    review_repo.bulk_create(created)

    return ReviewImportResult(
        imported=len(created),
        skipped=len(errors),
        errors=errors,
        items=created,
    )


@router.post("/{review_id}/analyze", response_model=AnalysisResult)
async def analyze_review(
    review_id: str,
    review_repo: JSONRepository = Depends(get_review_repo),
    product_repo: JSONRepository = Depends(get_product_repo),
    rec_service: RecommendationService = Depends(get_recommendation_service),
):
    review = review_repo.get(review_id)
    if not review:
        raise HTTPException(404, "Review not found")

    product = product_repo.get(review.product_id) if review.product_id else None

    # CLIP/DINO/YOLO inference is synchronous and CPU/GPU-bound. Running
    # it in a threadpool keeps the event loop free for other requests
    # instead of blocking the whole server for the duration of one
    # analysis (these can take a few seconds).
    result = await run_in_threadpool(rec_service.analyze_review, review=review, product=product)

    review.analysis = result
    # Status is NOT set automatically — moderator decides manually
    # via the action buttons on the ReviewDetail page.
    review_repo.update(review.id, review)

    return result
