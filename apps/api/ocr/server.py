import hmac
import os
import tempfile
import threading
from io import BytesIO
from pathlib import Path
from typing import Any, Iterable, Optional

from fastapi import FastAPI, File, Header, HTTPException, UploadFile
from PIL import Image, ImageOps, UnidentifiedImageError
from starlette.concurrency import run_in_threadpool
from paddleocr import PaddleOCR

API_KEY = os.environ.get("PADDLE_OCR_API_KEY")
if not API_KEY:
    raise RuntimeError("PADDLE_OCR_API_KEY must be configured")

MAX_IMAGE_BYTES = 10 * 1024 * 1024
MAX_IMAGE_PIXELS = 25_000_000
SUPPORTED_IMAGE_TYPES = {
    "image/jpeg": ".jpg",
    "image/png": ".png",
    "image/webp": ".webp",
}

app = FastAPI()
ocr = PaddleOCR(
    text_detection_model_name="PP-OCRv6_small_det",
    text_recognition_model_name="PP-OCRv6_small_rec",
    engine="paddle_static",
    engine_config={
        "device_type": "cpu",
        "run_mode": "paddle",
        "enable_new_ir": False,
    },
    use_doc_orientation_classify=False,
    use_doc_unwarping=False,
    use_textline_orientation=False,
)
inference_lock = threading.Lock()


@app.get("/health")
async def health() -> dict[str, str]:
    return {"status": "ok"}


def extract_text(results: Iterable[Any]) -> str:
    lines: list[str] = []
    for result in results:
        payload = result.json
        if not isinstance(payload, dict):
            raise RuntimeError("Unexpected PaddleOCR result format")
        data = payload.get("res", payload)
        if not isinstance(data, dict) or not isinstance(data.get("rec_texts"), list):
            raise RuntimeError("PaddleOCR result does not contain recognized text")
        lines.extend(
            text.strip()
            for text in data["rec_texts"]
            if isinstance(text, str) and text.strip()
        )
    return "\n".join(lines)


def run_ocr(image_path: Path) -> str:
    with inference_lock:
        return extract_text(ocr.predict(input=str(image_path)))


@app.post("/ocr")
async def recognize_receipt(
    image: UploadFile = File(...),
    authorization: Optional[str] = Header(default=None),
) -> dict[str, str]:
    if not hmac.compare_digest(authorization or "", f"Bearer {API_KEY}"):
        await image.close()
        raise HTTPException(status_code=401, detail="Unauthorized")

    try:
        if image.content_type not in SUPPORTED_IMAGE_TYPES:
            raise HTTPException(status_code=415, detail="Unsupported image format")
        image_bytes = await image.read(MAX_IMAGE_BYTES + 1)
    finally:
        await image.close()

    if len(image_bytes) > MAX_IMAGE_BYTES:
        raise HTTPException(status_code=413, detail="Image exceeds the 10 MB limit")

    try:
        with Image.open(BytesIO(image_bytes)) as source:
            if (
                source.width <= 0
                or source.height <= 0
                or source.width * source.height > MAX_IMAGE_PIXELS
            ):
                raise HTTPException(status_code=413, detail="Image dimensions are too large")
            normalized = ImageOps.exif_transpose(source)
            normalized.load()
            normalized = normalized.convert("RGB")
    except (UnidentifiedImageError, OSError, Image.DecompressionBombError) as error:
        raise HTTPException(status_code=400, detail="Invalid image file") from error

    image_path: Optional[Path] = None
    try:
        with tempfile.NamedTemporaryFile(suffix=".jpg", delete=False) as temporary:
            image_path = Path(temporary.name)
            normalized.save(temporary, format="JPEG", quality=95, optimize=True)
        text = await run_in_threadpool(run_ocr, image_path)
    finally:
        if image_path is not None:
            image_path.unlink(missing_ok=True)

    return {"text": text}
