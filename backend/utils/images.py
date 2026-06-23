"""
Image upload handling: validate, save to disk under uploads/<subdir>/,
return a /static/... URL the frontend can drop straight into <img src>.

Also handles external image URLs (Unsplash, Pexels, direct .jpg/.png
links, etc.) — these are validated for basic structure and stored as-is
without being downloaded or copied.

IMPORTANT — ML services on Windows:
PIL.Image.open() and cv2/ultralytics cannot open HTTP URLs as file paths
on Windows (OSError: [Errno 22] Invalid argument). Use download_to_temp()
to fetch any external URL to a local temp file before passing to ML libs.
"""

import os
import re
import tempfile
import urllib.request
import uuid
from contextlib import contextmanager
from pathlib import Path
from typing import Generator

from fastapi import HTTPException, UploadFile

ALLOWED_CONTENT_TYPES = {"image/jpeg", "image/png", "image/webp"}
_IMAGE_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp", ".gif"}
_URL_RE = re.compile(r"^https?://[^\s\"'<>]+", re.IGNORECASE)


def validate_image_url(url: str) -> str:
    url = url.strip()
    if not _URL_RE.match(url):
        raise HTTPException(
            status_code=400,
            detail=f"Invalid image URL (must start with http:// or https://): {url!r}",
        )
    path_lower = url.split("?")[0].lower()
    suffix = Path(path_lower).suffix
    if suffix and suffix not in _IMAGE_EXTENSIONS:
        raise HTTPException(
            status_code=400,
            detail=f"URL does not appear to point to an image (suffix {suffix!r}): {url!r}",
        )
    return url


def validate_image(file: UploadFile) -> None:
    if file.content_type not in ALLOWED_CONTENT_TYPES:
        raise HTTPException(
            status_code=400,
            detail=f"Unsupported image type: {file.content_type}. "
                   f"Allowed: {', '.join(sorted(ALLOWED_CONTENT_TYPES))}",
        )


async def save_upload(file: UploadFile, subdir: str, base_dir: Path) -> str:
    directory = base_dir / subdir
    directory.mkdir(parents=True, exist_ok=True)
    ext = Path(file.filename or "").suffix.lower() or ".jpg"
    name = f"{uuid.uuid4()}{ext}"
    content = await file.read()
    (directory / name).write_bytes(content)
    return f"/static/{subdir}/{name}"


def static_url_to_path(url_or_path: str, uploads_dir: Path) -> str:
    """
    Convert a /static/... URL back into a local filesystem path.
    External http/https URLs are returned unchanged — use local_image_path()
    below to get a guaranteed-local path for ML libraries.
    """
    if url_or_path.startswith("/static/"):
        return str(uploads_dir / url_or_path.removeprefix("/static/"))
    return url_or_path


def _download_to_temp(url: str) -> str:
    """Download an HTTP URL to a NamedTemporaryFile, return its path."""
    suffix = Path(url.split("?")[0]).suffix or ".jpg"
    fd, tmp_path = tempfile.mkstemp(suffix=suffix)
    os.close(fd)
    headers = {"User-Agent": "Mozilla/5.0"}
    req = urllib.request.Request(url, headers=headers)
    with urllib.request.urlopen(req, timeout=15) as resp:
        with open(tmp_path, "wb") as f:
            f.write(resp.read())
    return tmp_path


@contextmanager
def local_image_path(url_or_path: str, uploads_dir: Path) -> Generator[str, None, None]:
    """
    Context manager that yields a guaranteed-local filesystem path.

    If url_or_path is an external http/https URL it is downloaded to a
    temp file which is deleted on exit. /static/... paths and already-local
    paths are yielded directly without any copy.

    Usage:
        with local_image_path(review.images[0], settings.uploads_dir) as path:
            result = clip_service.encode_image(path)
    """
    resolved = static_url_to_path(url_or_path, uploads_dir)

    if resolved.startswith(("http://", "https://")):
        tmp = _download_to_temp(resolved)
        try:
            yield tmp
        finally:
            try:
                os.unlink(tmp)
            except OSError:
                pass
    else:
        yield resolved
