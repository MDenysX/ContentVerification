from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from config import settings
from routers import dashboard, moderation, products, reviews

settings.ensure_dirs()


@asynccontextmanager
async def lifespan(app: FastAPI):
    settings.ensure_dirs()
    yield


app = FastAPI(title="Content Verification API", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.mount("/static", StaticFiles(directory=settings.uploads_dir), name="static")

# Routers registered at both / and /api so the app works regardless of
# whether VITE_API_URL ends with /api or not.
for _prefix in ("", "/api"):
    app.include_router(products.router,   prefix=_prefix)
    app.include_router(reviews.router,    prefix=_prefix)
    app.include_router(moderation.router, prefix=_prefix)
    app.include_router(dashboard.router,  prefix=_prefix)


@app.get("/health")
@app.get("/api/health")
def health():
    return {"status": "ok"}
