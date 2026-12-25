import os
from urllib.parse import urlparse

from fastapi import APIRouter, Depends, File, Form, HTTPException, Request, UploadFile, status
from pydantic import BaseModel
from typing import Optional
from .. import auth, models, storage

router = APIRouter(prefix="/api/upload", tags=["Media Upload"])


class PresignUploadRequest(BaseModel):
    filename: str = "upload.bin"
    content_type: str = "application/octet-stream"
    folder: Optional[str] = "media"


@router.post("/presign")
def presign_media_upload(
    payload: PresignUploadRequest,
    current_user: models.UserAccount = Depends(auth.get_current_user),
):
    """
    Return a short-lived S3 presigned PUT URL so mobile/web clients upload media
    directly to S3 without passing large files through the API server.
    """
    return storage.create_presigned_upload(
        filename=payload.filename,
        content_type=payload.content_type,
        folder=payload.folder or "media",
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

    url = storage.upload_bytes(contents, filename, content_type, folder=folder or "media")
    if "/uploads/" in url:
        stored_name = os.path.basename(urlparse(url).path)
        url = f"{str(request.base_url).rstrip('/')}/uploads/{stored_name}"
    return {"status": "success", "url": url}
