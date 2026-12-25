import os
from urllib.parse import urlparse

from fastapi import APIRouter, Depends, File, Form, HTTPException, Request, UploadFile, status
from fastapi.responses import RedirectResponse
from pydantic import BaseModel
from typing import Optional
from .. import auth, models, storage

router = APIRouter(prefix="/api/upload", tags=["Media Upload"])


class PresignUploadRequest(BaseModel):
    filename: str = "upload.bin"
    content_type: str = "application/octet-stream"
    folder: Optional[str] = "media"


@router.get("/media/{key:path}")
def redirect_s3_media(key: str):
    """
    Redirect directly to a fresh S3 presigned GET URL so private S3 bucket
    objects load cleanly on mobile/web without expiring DB links or buffering
    media bytes through FastAPI.
    """
    signed_url = storage.generate_presigned_get_url(key, expires_in=3600)
    if not signed_url:
        raise HTTPException(status_code=404, detail="Media object unavailable")
    return RedirectResponse(
        url=signed_url,
        status_code=302,
        headers={"Cache-Control": "private, max-age=3000"},
    )


@router.post("/presign")
def presign_media_upload(
    request: Request,
    payload: PresignUploadRequest,
    current_user: models.UserAccount = Depends(auth.get_current_user),
):
    """
    Return a short-lived S3 presigned PUT URL so mobile/web clients upload media
    directly to S3 without passing large files through the API server.
    """
    base_url = str(request.base_url).rstrip("/")
    return storage.create_presigned_upload(
        filename=payload.filename,
        content_type=payload.content_type,
        folder=payload.folder or "media",
        base_url=base_url,
    )


@router.post("", status_code=status.HTTP_201_CREATED)
async def upload_media_file(
    request: Request,
    file: UploadFile = File(...),
    folder: Optional[str] = Form("media"),
    current_user: models.UserAccount = Depends(auth.get_current_user),
):
    """
    Upload an image, video, audio file or avatar to AWS S3 (or server storage).
    Returns the public URL to the uploaded asset.
    """
    contents = await file.read()
    if not contents:
        raise HTTPException(status_code=400, detail="Empty file upload")

    filename = file.filename or "file.bin"
    content_type = file.content_type or "application/octet-stream"
    base_url = str(request.base_url).rstrip("/")

    url = storage.upload_bytes(
        contents,
        filename,
        content_type,
        folder=folder or "media",
        base_url=base_url,
    )
    if "/uploads/" in url:
        stored_name = os.path.basename(urlparse(url).path)
        url = f"{base_url}/uploads/{stored_name}"
    return {"status": "success", "url": url}
