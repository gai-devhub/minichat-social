import os
import uuid
from functools import lru_cache
from datetime import datetime, timezone
from urllib.parse import unquote, urlparse
import boto3
from sqlalchemy.orm import Session
from . import models

# Environment config for S3
AWS_ACCESS_KEY_ID = os.getenv("AWS_ACCESS_KEY_ID", "")
AWS_SECRET_ACCESS_KEY = os.getenv("AWS_SECRET_ACCESS_KEY", "")
AWS_REGION = os.getenv("AWS_REGION", os.getenv("AWS_S3_REGION", "us-east-1"))
AWS_S3_BUCKET = os.getenv("AWS_S3_BUCKET", os.getenv("AWS_BUCKET_NAME", ""))
AWS_S3_ENDPOINT = os.getenv("AWS_S3_ENDPOINT", "")  # Optional custom endpoint (MinIO / Cloudflare R2)
AWS_CLOUDFRONT_DOMAIN = os.getenv("AWS_CLOUDFRONT_DOMAIN", "").strip()  # Optional CloudFront CDN domain
AWS_S3_PUBLIC_READ = os.getenv("AWS_S3_PUBLIC_READ", "false").strip().lower() in ("1", "true", "yes")


def _extract_s3_key(file_url: str) -> str | None:
    if not file_url or not isinstance(file_url, str):
        return None
    parsed = urlparse(file_url)
    path = unquote(parsed.path or "")
    if "/api/upload/media/" in path:
        key = path.split("/api/upload/media/", 1)[1].lstrip("/")
        return key or None
    if AWS_S3_BUCKET:
        if f"/{AWS_S3_BUCKET}/" in path:
            return path.split(f"/{AWS_S3_BUCKET}/", 1)[1].lstrip("/") or None
        if parsed.netloc.lower().startswith(f"{AWS_S3_BUCKET.lower()}."):
            return path.lstrip("/") or None
    if ".amazonaws.com/" in file_url:
        return file_url.split(".amazonaws.com/", 1)[1].split("?", 1)[0].lstrip("/") or None
    return None


def _build_public_s3_url(key: str, base_url: str | None = None) -> str:
    clean_key = key.lstrip("/")
    if AWS_CLOUDFRONT_DOMAIN:
        base = AWS_CLOUDFRONT_DOMAIN if AWS_CLOUDFRONT_DOMAIN.startswith("http") else f"https://{AWS_CLOUDFRONT_DOMAIN}"
        return f"{base.rstrip('/')}/{clean_key}"
    if AWS_S3_PUBLIC_READ:
        if AWS_S3_ENDPOINT:
            return f"{AWS_S3_ENDPOINT.rstrip('/')}/{AWS_S3_BUCKET}/{clean_key}"
        if "." in AWS_S3_BUCKET:
            return f"https://s3.{AWS_REGION}.amazonaws.com/{AWS_S3_BUCKET}/{clean_key}"
        return f"https://{AWS_S3_BUCKET}.s3.{AWS_REGION}.amazonaws.com/{clean_key}"
    # Private S3 bucket (AWS default / Block Public Access): serve via fast 302 redirect
    # to a fresh presigned GET URL so URLs stored in DB never expire and zero media bytes
    # flow through FastAPI RAM.
    server_host = (base_url or os.getenv("SERVER_BASE_URL", "http://127.0.0.1:8000")).rstrip("/")
    return f"{server_host}/api/upload/media/{clean_key}"


def generate_presigned_get_url(key: str, expires_in: int = 3600) -> str | None:
    """Sign a short-lived S3 GET URL locally (sub-millisecond, no AWS network call)."""
    s3_client = get_s3_client()
    if not s3_client or not AWS_S3_BUCKET:
        return None
    clean_key = (key or "").lstrip("/")
    if not clean_key or ".." in clean_key:
        return None
    try:
        return s3_client.generate_presigned_url(
            ClientMethod="get_object",
            Params={"Bucket": AWS_S3_BUCKET, "Key": clean_key},
            ExpiresIn=expires_in,
        )
    except Exception as e:
        print(f"Presigned GET URL error: {e}")
        return None


def create_presigned_upload(
    filename: str,
    content_type: str = "application/octet-stream",
    folder: str = "media",
    expires_in: int = 300,
    base_url: str | None = None,
) -> dict:
    """
    Generate a short-lived S3 presigned PUT URL so clients upload directly to S3
    without buffering media bytes through FastAPI RAM.
    """
    s3_client = get_s3_client()
    if not s3_client or not AWS_S3_BUCKET:
        return {"direct": False}

    ext = os.path.splitext(filename or "")[1] or ".bin"
    safe_folder = (folder or "media").strip("/").replace("..", "")
    key = f"{safe_folder}/{uuid.uuid4().hex}{ext}"

    try:
        upload_url = s3_client.generate_presigned_url(
            ClientMethod="put_object",
            Params={
                "Bucket": AWS_S3_BUCKET,
                "Key": key,
                "ContentType": content_type or "application/octet-stream",
                "CacheControl": "public, max-age=31536000, immutable",
            },
            ExpiresIn=expires_in,
        )
        return {
            "direct": True,
            "upload_url": upload_url,
            "public_url": _build_public_s3_url(key, base_url=base_url),
            "key": key,
            "headers": {
                "Content-Type": content_type or "application/octet-stream",
                "Cache-Control": "public, max-age=31536000, immutable",
            },
        }
    except Exception as e:
        print(f"Presigned upload URL error: {e}")
        return {"direct": False}

UPLOAD_DIR = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "uploads")
os.makedirs(UPLOAD_DIR, exist_ok=True)


def get_s3_client():
    if not AWS_ACCESS_KEY_ID or not AWS_SECRET_ACCESS_KEY or not AWS_S3_BUCKET:
        return None
    kwargs = {
        "aws_access_key_id": AWS_ACCESS_KEY_ID,
        "aws_secret_access_key": AWS_SECRET_ACCESS_KEY,
        "region_name": AWS_REGION,
    }
    if AWS_S3_ENDPOINT:
        kwargs["endpoint_url"] = AWS_S3_ENDPOINT
    return boto3.client("s3", **kwargs)


def upload_bytes(
    file_bytes: bytes,
    filename: str,
    content_type: str = "image/jpeg",
    folder: str = "media",
    base_url: str | None = None,
) -> str:
    """
    Upload file bytes to AWS S3 (or local uploads directory if S3 is not configured).
    Returns the public URL to the file.
    """
    ext = os.path.splitext(filename)[1]
    unique_name = f"{folder}/{uuid.uuid4().hex}{ext}"

    s3_client = get_s3_client()
    if s3_client and AWS_S3_BUCKET:
        try:
            s3_client.put_object(
                Bucket=AWS_S3_BUCKET,
                Key=unique_name,
                Body=file_bytes,
                ContentType=content_type,
                CacheControl="public, max-age=31536000, immutable",
            )
            return _build_public_s3_url(unique_name, base_url=base_url)
        except Exception as e:
            print(f"Error uploading to S3, falling back to local storage: {e}")

    # Fallback to local server storage
    local_file_path = os.path.join(UPLOAD_DIR, os.path.basename(unique_name))
    with open(local_file_path, "wb") as f:
        f.write(file_bytes)

    server_host = os.getenv("SERVER_BASE_URL", "http://127.0.0.1:8000").rstrip("/")
    return f"{server_host}/uploads/{os.path.basename(unique_name)}"


def delete_file(file_url: str) -> bool:
    """
    Delete a file from AWS S3 or local uploads directory.
    """
    if not file_url or not isinstance(file_url, str):
        return False

    s3_client = get_s3_client()
    if s3_client and AWS_S3_BUCKET:
        try:
            key = _extract_s3_key(file_url)
            if key:
                s3_client.delete_object(Bucket=AWS_S3_BUCKET, Key=key)
                print(f"Automatically deleted S3 object from bucket '{AWS_S3_BUCKET}': {key}")
                return True
        except Exception as e:
            print(f"Error deleting file from S3: {e}")

    # Check local server storage
    parsed_url = urlparse(file_url)
    if "/uploads/" in parsed_url.path:
        fname = unquote(parsed_url.path.split("/uploads/")[-1]).strip()
        local_path = os.path.join(UPLOAD_DIR, fname)
        if os.path.exists(local_path):
            try:
                os.remove(local_path)
                print(f"Automatically deleted local upload: {fname}")
                return True
            except Exception as e:
                print(f"Error removing local file: {e}")
                return False
        # Treat an already-removed file as successfully cleaned up.
        return True

    return False


def is_managed_upload_url(file_url: str) -> bool:
    """Return whether a URL points to storage managed by this backend."""
    if not file_url:
        return False
    parsed_url = urlparse(file_url)
    if "/uploads/" in parsed_url.path or "/api/upload/media/" in parsed_url.path:
        return True
    if AWS_S3_BUCKET and (
        AWS_S3_BUCKET in parsed_url.netloc or f"/{AWS_S3_BUCKET}/" in parsed_url.path
    ):
        return True
    return False


@lru_cache(maxsize=4096)
def get_file_size_bytes(file_url: str) -> int:
    """Return the stored object size for a MiniChat upload, or zero if unavailable."""
    if not file_url:
        return 0

    parsed = urlparse(file_url)
    path = unquote(parsed.path)
    if "/uploads/" in path:
        filename = path.rsplit("/uploads/", 1)[1].split("?", 1)[0]
        local_path = os.path.join(UPLOAD_DIR, os.path.basename(filename))
        try:
            return os.path.getsize(local_path)
        except OSError:
            return 0

    client = get_s3_client()
    if not client or not AWS_S3_BUCKET:
        return 0

    key = _extract_s3_key(file_url)
    if not key:
        return 0

    try:
        response = client.head_object(Bucket=AWS_S3_BUCKET, Key=key.split("?", 1)[0])
        return int(response.get("ContentLength", 0))
    except Exception:
        return 0


from sqlalchemy import event


@event.listens_for(models.Message, "after_delete")
def message_after_delete_handler(mapper, connection, target):
    """Automatically purge message media from S3/storage when message is deleted."""
    if target and getattr(target, "media_url", None):
        delete_file(target.media_url)


@event.listens_for(models.StatusStory, "after_delete")
def status_after_delete_handler(mapper, connection, target):
    """Automatically purge status media from S3/storage when status is deleted."""
    if target:
        for attr in ["image_url", "video_url", "audio_url"]:
            url = getattr(target, attr, None)
            if url:
                delete_file(url)


@event.listens_for(models.UserAccount, "after_delete")
def user_after_delete_handler(mapper, connection, target):
    """Automatically purge avatar from S3/storage when user is deleted."""
    if target and getattr(target, "avatar_url", None):
        delete_file(target.avatar_url)


@event.listens_for(models.Conversation, "after_delete")
def conversation_after_delete_handler(mapper, connection, target):
    """Automatically purge conversation avatar from S3/storage when conversation is deleted."""
    if target and getattr(target, "avatar_url", None):
        delete_file(target.avatar_url)


def cleanup_expired_statuses(db: Session) -> int:
    """
    Query expired status stories from PostgreSQL, delete their media from S3/storage,
    and remove the records from the database.
    """
    now = datetime.now(timezone.utc)
    expired_stories = (
        db.query(models.StatusStory)
        .filter(models.StatusStory.expires_at.isnot(None), models.StatusStory.expires_at <= now)
        .with_for_update(skip_locked=True)
        .all()
    )

    deleted_count = 0
    for s in expired_stories:
        media_urls = [s.image_url, s.video_url, s.audio_url]
        failed_urls = []
        for media_url in filter(None, media_urls):
            # External media URLs are not ours to remove. For uploads owned by
            # this service, retain the expired row and retry if storage fails.
            if is_managed_upload_url(media_url) and not delete_file(media_url):
                failed_urls.append(media_url)
        if failed_urls:
            print(
                f"Keeping expired status {s.id} for retry because "
                f"{len(failed_urls)} media object(s) could not be deleted."
            )
            continue
        # Purge cross-tier story views from minichat_analytics_db before deleting the story
        db.query(models.StatusView).filter_by(status_id=s.id).delete(synchronize_session=False)
        db.delete(s)
        deleted_count += 1

    if deleted_count > 0:
        db.commit()

    return deleted_count
