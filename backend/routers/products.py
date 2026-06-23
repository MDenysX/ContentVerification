import json
import uuid
from datetime import date as date_cls
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile

from config import settings
from deps import get_product_repo
from schemas.product import Product, ProductImportResult, ProductListResponse
from storage import JSONRepository
from utils.images import save_upload, validate_image, validate_image_url

router = APIRouter(prefix="/products", tags=["products"])

SortField = Literal["date", "category", "name"]
SortOrder = Literal["asc", "desc"]


@router.get("", response_model=ProductListResponse)
def list_products(
    search: str = "",
    category: str = "",
    sort_field: SortField = "date",
    sort_order: SortOrder = "desc",
    page: int = 1,
    page_size: int = 6,
    repo: JSONRepository = Depends(get_product_repo),
):
    items = repo.list()

    if search.strip():
        q = search.strip().lower()
        items = [p for p in items if q in p.name.lower() or q in p.description.lower()]

    if category:
        items = [p for p in items if p.category == category]

    reverse = sort_order == "desc"
    if sort_field == "date":
        items.sort(key=lambda p: p.date, reverse=reverse)
    elif sort_field == "category":
        items.sort(key=lambda p: p.category, reverse=reverse)
    else:
        items.sort(key=lambda p: p.name, reverse=reverse)

    total = len(items)
    start = (page - 1) * page_size
    page_items = items[start : start + page_size]

    return ProductListResponse(items=page_items, total=total, page=page, page_size=page_size)


@router.get("/categories", response_model=list[str])
def list_categories(repo: JSONRepository = Depends(get_product_repo)):
    return sorted({p.category for p in repo.list()})


# NOTE: /import must be declared before /{product_id} — otherwise FastAPI
# would try to match "import" as a product_id on GET requests. For POST this
# is not strictly necessary (different HTTP method), but keeping literal routes
# before parameterised ones is the conventional safe order.
@router.post("/import", response_model=ProductImportResult)
async def import_products(
    file: UploadFile = File(...),
    repo: JSONRepository = Depends(get_product_repo),
):
    """
    Bulk import from a .json file — array of objects with:
      id?          string   (optional; generated if absent)
      name         string   (required)
      category     string   (required)
      description  string   (required)
      images?      string[] (optional; external URLs stored as-is)
      date?        string   (ignored; always set to today)

    Valid rows are imported; invalid rows are logged in errors[] without
    aborting the whole batch.
    """
    if not (file.filename or "").endswith(".json"):
        raise HTTPException(400, "Файл повинен мати розширення .json")

    raw_bytes = await file.read()
    try:
        raw = json.loads(raw_bytes.decode("utf-8"))
    except (json.JSONDecodeError, UnicodeDecodeError) as exc:
        raise HTTPException(400, f"Помилка парсингу JSON: {exc}")

    raw_items = raw if isinstance(raw, list) else [raw]
    existing_ids = {p.id for p in repo.list()}

    created: list[Product] = []
    errors: list[str] = []

    for idx, item in enumerate(raw_items):
        try:
            if not isinstance(item, dict):
                raise ValueError("очікується JSON-об'єкт")

            name = str(item.get("name", "")).strip()
            category = str(item.get("category", "")).strip()
            description = str(item.get("description", "")).strip()

            if not name:
                raise ValueError("поле 'name' є обов'язковим")
            if not category:
                raise ValueError("поле 'category' є обов'язковим")
            if not description:
                raise ValueError("поле 'description' є обов'язковим")

            raw_images = item.get("images", [])
            images: list[str] = []
            if isinstance(raw_images, list):
                for url in raw_images:
                    url_str = str(url).strip()
                    if url_str and url_str.startswith(("http://", "https://")):
                        images.append(url_str)

            new_id = str(item.get("id") or uuid.uuid4())
            if new_id in existing_ids:
                errors.append(f"рядок {idx + 1}: id '{new_id}' вже існує — пропущено")
                continue

            created.append(
                Product(
                    id=new_id,
                    name=name,
                    category=category,
                    description=description,
                    images=images,
                    date=date_cls.today().isoformat(),
                )
            )
        except Exception as exc:  # noqa: BLE001
            errors.append(f"рядок {idx + 1}: {exc}")

    repo.bulk_create(created)

    return ProductImportResult(
        imported=len(created),
        skipped=len(errors),
        errors=errors,
        items=created,
    )


@router.get("/{product_id}", response_model=Product)
def get_product(product_id: str, repo: JSONRepository = Depends(get_product_repo)):
    product = repo.get(product_id)
    if not product:
        raise HTTPException(404, "Product not found")
    return product


@router.delete("/{product_id}", status_code=204)
def delete_product(product_id: str, repo: JSONRepository = Depends(get_product_repo)):
    if not repo.delete(product_id):
        raise HTTPException(404, "Product not found")


@router.post("", response_model=Product, status_code=201)
async def create_product(
    name: str = Form(...),
    category: str = Form(...),
    description: str = Form(...),
    images: list[UploadFile] = File(default_factory=list),
    image_urls: Annotated[list[str], Form()] = [],
    repo: JSONRepository = Depends(get_product_repo),
):
    if not name.strip():
        raise HTTPException(400, "Вкажіть назву товару")
    if not description.strip():
        raise HTTPException(400, "Додайте опис товару")

    all_images: list[str] = []

    for img in images:
        if not img.filename:
            continue
        validate_image(img)
        all_images.append(await save_upload(img, "products", settings.uploads_dir))

    for url in image_urls:
        url = url.strip()
        if url:
            all_images.append(validate_image_url(url))

    product = Product(
        id=str(uuid.uuid4()),
        name=name.strip(),
        category=category,
        description=description.strip(),
        images=all_images,
        date=date_cls.today().isoformat(),
    )
    repo.create(product)
    return product
