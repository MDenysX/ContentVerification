# Content Verification API

FastAPI backend for the product/review verification frontend. Data is
stored as JSON files (no database), per your request — see the
"Storage" section below for what that does and doesn't give you.

## Setup

```bash
cd backend
python3 -m venv venv && source venv/bin/activate

pip install -r requirements.txt
# CLIP is not on PyPI — install it separately:
pip install git+https://github.com/openai/CLIP.git

cp .env.example .env   # optional, defaults work out of the box
```

Put your trained YOLO weights at `models/best.pt` (or point
`APP_YOLO_MODEL_PATH` in `.env` at wherever they actually are).

```bash
uvicorn main:app --reload --port 8000
```

Run this from inside `backend/` — `defect_detection_service.py`'s
`draw_boxes()` writes annotated images to a relative `uploads/results/`
path, and running from elsewhere will write them somewhere unexpected.

Visit `http://localhost:8000/docs` for interactive API docs.

## What was actually tested

`torch`/`ultralytics`/`timm`/CLIP are too heavy to install in the
sandbox this was built in, so the real ML services were never run
end-to-end here. What **was** tested, by temporarily swapping in
lightweight stand-ins for `CLIPService`/`DINOService`/`YOLOService` and
hitting the real HTTP routes with `TestClient`:

- Every router (products, reviews, moderation, dashboard) — CRUD,
  filtering, sorting, pagination, validation errors, 404s
- Image upload → static file serving round-trip
- JSON bulk import (valid rows imported, invalid rows reported, partial
  failures don't kill the batch)
- The `recommendation_service.py` merge logic specifically — risk
  combination (max-of-three, not average), confidence scoring, issue
  translation/deduplication, and graceful behavior when there's no
  matched product or no image at all
- The high-risk → review auto-marked `negative` side effect
- A real bug this caught and fixed: `JSONRepository.list()` (the method
  name) was shadowing the builtin `list` type in its own class body,
  breaking `list[T]` annotations elsewhere in the same class — fixed
  with `from __future__ import annotations` in `storage.py`

What **wasn't** tested: actual YOLO/CLIP/DINO inference, since that
needs your real model weights and the heavy dependencies. The plumbing
around them (threadpool execution, shared model instances, path
conversion) is exercised by the stub-based tests above, but the
predictions themselves are on you to verify once the real models are
wired in.

## What changed in the files you gave me

- `text_analysis_service.py`: added a `wrong_color` keyword category.
  The original had `wrong_product`, `damaged_product`, `low_quality`,
  `missing_parts` — but the flagship scenario in your own mockups
  ("замовив чорні, прийшли сірі") is a color mismatch, which nothing
  detected before this.
- `text_analysis_service.py` / `image_similarity_service.py`: both now
  accept an optional pre-built `CLIPService`/`DINOService` instance
  instead of always constructing their own. Without this,
  `RecommendationService` would load the CLIP model two or three times
  over (once per service that uses it) and DINO twice.
- `yolo_service.py`, `clip_service.py`, `dino_service.py`,
  `defect_detection_service.py`: untouched.

## Storage — what JSON files do and don't give you

`storage.py` is a generic repository: one `.json` file per resource,
read-modify-write under a thread lock, atomic via temp-file + rename.
This is fine for a single-process deployment with a moderate amount of
data. It is **not** safe across multiple processes — if you run
`uvicorn --workers 2+` (or any multi-process setup), each process gets
its own lock and you can lose writes. Keep it to one worker, or this
is the first thing to swap for a real database if you outgrow it.

## Endpoints

| Method | Path | Purpose |
|---|---|---|
| GET | `/products` | list, with `search`, `category`, `sort_field`, `sort_order`, `page`, `page_size` |
| GET | `/products/categories` | distinct categories, for the filter dropdown |
| GET | `/products/{id}` | single product |
| POST | `/products` | create (multipart: `name`, `category`, `description`, `images[]`) |
| GET | `/reviews` | list, with `status`, `sort_by`, `page`, `page_size` |
| GET | `/reviews/{id}` | single review, includes cached `analysis` if it's been run |
| POST | `/reviews` | create (multipart form, same shape as the manual form in ReviewUpload.tsx) |
| POST | `/reviews/import` | bulk import a `.json` file (same format as ReviewUpload.tsx's EXAMPLE_JSON) |
| POST | `/reviews/{id}/analyze` | run the full text+image+defect pipeline, cache + return the verdict |
| GET | `/moderation/queue` | pending reviews with analysis, sorted highest-risk first; optional `risk_level` filter |
| GET | `/moderation/stats` | counts for the three stat cards in Moderation.tsx |
| POST | `/moderation/{id}/{approve\|reject\|escalate\|skip}` | moderator action |
| GET | `/dashboard/stats` | the four stat cards in Dashboard.tsx |
| GET | `/dashboard/weekly` | last 7 days, positive/negative counts |
| GET | `/dashboard/problem-types` | issue distribution, for the pie chart |

All JSON responses use camelCase (`riskLevel`, `aiConfidence`,
`productId`, ...) to match the existing TSX shapes directly — no
transform layer needed on the frontend. The nested raw detector output
(`textAnalysis`, `imageAnalysis`, `defectAnalysis` inside an analysis
result) keeps its original snake_case keys, since those are passed
through unmodified from the underlying services for debugging.

## Still on you, frontend-side

This backend doesn't help with the gap I flagged earlier: `DataContext`
still needs to go from local React state to actual `fetch`/`axios`
calls against these endpoints, and `ProductUpload`/`ReviewUpload` need
to submit real files via `FormData` instead of embedding base64 data
URLs. Happy to take that on next if useful.
