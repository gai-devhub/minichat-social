"""
Direct-to-Cloud Backup & Restore Router (Google Drive, OneDrive, Dropbox).

Uploads and downloads encrypted MiniChat backup envelopes directly into the
user's real cloud account private App Folder (no local file picker or share sheet):
  - Google Drive : Drive API v3 `appDataFolder` (scope: `drive.appdata`)
  - OneDrive     : Microsoft Graph `me/drive/special/approot` (scope: `Files.ReadWrite.AppFolder`)
  - Dropbox      : Dropbox API v2 App Folder (`/minichat-backup.mcbackup`)

OAuth access/refresh tokens are encrypted at rest with AES-256-GCM in
`cloud_backup_connections` (`minichat_users_db`).
"""

from __future__ import annotations

import json
import os
import ssl
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, Optional, Tuple
from uuid import UUID

try:
    import certifi
except ImportError:
    certifi = None

from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import HTMLResponse, RedirectResponse
from jose import JWTError, jwt
from sqlalchemy.orm import Session

from .. import auth, db as database, models

router = APIRouter(prefix="/api/cloud-backup", tags=["cloud-backup"])

BACKUP_REMOTE_FILENAME = "minichat-backup.mcbackup"
SUPPORTED_OAUTH_PROVIDERS = ("google_drive", "onedrive", "dropbox")


def _ssl_context() -> ssl.SSLContext:
    if certifi:
        return ssl.create_default_context(cafile=certifi.where())
    return ssl.create_default_context()


def _http_request(
    url: str,
    method: str = "GET",
    headers: Optional[Dict[str, str]] = None,
    data: Optional[bytes] = None,
    timeout: int = 20,
) -> Tuple[int, bytes]:
    req = urllib.request.Request(url, data=data, headers=headers or {}, method=method)
    try:
        with urllib.request.urlopen(req, timeout=timeout, context=_ssl_context()) as resp:
            return resp.status, resp.read()
    except urllib.error.HTTPError as err:
        body = err.read() if hasattr(err, "read") else b""
        return err.code, body


def _provider_config(provider: str) -> Dict[str, str]:
    base_url = (os.getenv("SERVER_BASE_URL") or "http://127.0.0.1:8000").rstrip("/")
    callback_url = f"{base_url}/api/cloud-backup/callback/{provider}"

    if provider == "google_drive":
        return {
            "client_id": os.getenv("GOOGLE_OAUTH_CLIENT_ID", "").strip(),
            "client_secret": os.getenv("GOOGLE_OAUTH_CLIENT_SECRET", "").strip(),
            "auth_url": "https://accounts.google.com/o/oauth2/v2/auth",
            "token_url": "https://oauth2.googleapis.com/token",
            "scope": "https://www.googleapis.com/auth/drive.appdata https://www.googleapis.com/auth/userinfo.email https://www.googleapis.com/auth/userinfo.profile",
            "redirect_uri": os.getenv("GOOGLE_OAUTH_REDIRECT_URI", "").strip() or callback_url,
        }
    if provider == "onedrive":
        return {
            "client_id": os.getenv("MICROSOFT_OAUTH_CLIENT_ID", "").strip(),
            "client_secret": os.getenv("MICROSOFT_OAUTH_CLIENT_SECRET", "").strip(),
            "auth_url": "https://login.microsoftonline.com/common/oauth2/v2.0/authorize",
            "token_url": "https://login.microsoftonline.com/common/oauth2/v2.0/token",
            "scope": "Files.ReadWrite.AppFolder offline_access User.Read",
            "redirect_uri": os.getenv("MICROSOFT_OAUTH_REDIRECT_URI", "").strip() or callback_url,
        }
    if provider == "dropbox":
        return {
            "client_id": os.getenv("DROPBOX_OAUTH_CLIENT_ID", "").strip(),
            "client_secret": os.getenv("DROPBOX_OAUTH_CLIENT_SECRET", "").strip(),
            "auth_url": "https://www.dropbox.com/oauth2/authorize",
            "token_url": "https://api.dropboxapi.com/oauth2/token",
            "scope": "",
            "redirect_uri": os.getenv("DROPBOX_OAUTH_REDIRECT_URI", "").strip() or callback_url,
        }
    raise HTTPException(status_code=400, detail=f"Unsupported cloud OAuth provider: {provider}")


def _is_provider_configured(provider: str) -> bool:
    if provider not in SUPPORTED_OAUTH_PROVIDERS:
        return False
    cfg = _provider_config(provider)
    return bool(cfg["client_id"] and cfg["client_secret"])


def _fetch_cloud_profile(provider: str, access_token: str) -> Tuple[Optional[str], Optional[str]]:
    """Fetch (email, display_name) from the connected cloud provider."""
    auth_headers = {"Authorization": f"Bearer {access_token}"}
    try:
        if provider == "google_drive":
            status, body = _http_request("https://www.googleapis.com/oauth2/v2/userinfo", headers=auth_headers)
            if status == 200:
                info = json.loads(body.decode("utf-8"))
                return info.get("email"), info.get("name")
        elif provider == "onedrive":
            status, body = _http_request("https://graph.microsoft.com/v1.0/me", headers=auth_headers)
            if status == 200:
                info = json.loads(body.decode("utf-8"))
                return info.get("mail") or info.get("userPrincipalName"), info.get("displayName")
        elif provider == "dropbox":
            status, body = _http_request(
                "https://api.dropboxapi.com/2/users/get_current_account",
                method="POST",
                headers=auth_headers,
                data=b"",
            )
            if status == 200:
                info = json.loads(body.decode("utf-8"))
                return info.get("email"), (info.get("name") or {}).get("display_name")
    except Exception:
        pass
    return None, None


def _ensure_fresh_access_token(conn: models.CloudBackupConnection, db: Session) -> str:
    """Return a valid OAuth access token, refreshing automatically when expired."""
    now = datetime.now(timezone.utc)
    if conn.access_token and conn.expires_at:
        exp = conn.expires_at if conn.expires_at.tzinfo else conn.expires_at.replace(tzinfo=timezone.utc)
        if exp > now + timedelta(minutes=2):
            return conn.access_token
    elif conn.access_token and not conn.refresh_token:
        return conn.access_token

    if not conn.refresh_token:
        raise HTTPException(
            status_code=401,
            detail=f"Your {conn.provider} session expired. Please reconnect your cloud account.",
        )

    cfg = _provider_config(conn.provider)
    form = {
        "client_id": cfg["client_id"],
        "client_secret": cfg["client_secret"],
        "refresh_token": conn.refresh_token,
        "grant_type": "refresh_token",
    }
    encoded = urllib.parse.urlencode(form).encode("utf-8")
    status, body = _http_request(
        cfg["token_url"],
        method="POST",
        headers={"Content-Type": "application/x-www-form-urlencoded"},
        data=encoded,
    )
    if status != 200:
        raise HTTPException(
            status_code=401,
            detail=f"Could not refresh {conn.provider} authorization. Please reconnect your cloud account.",
        )
    token_data = json.loads(body.decode("utf-8"))
    new_access = token_data.get("access_token")
    if not new_access:
        raise HTTPException(status_code=401, detail="Cloud provider did not return an access token.")

    conn.access_token = new_access
    if token_data.get("refresh_token"):
        conn.refresh_token = token_data["refresh_token"]
    expires_in = int(token_data.get("expires_in") or 3500)
    conn.expires_at = now + timedelta(seconds=expires_in)
    conn.updated_at = now
    db.commit()
    return new_access


def _google_find_backup_file_id(access_token: str) -> Optional[str]:
    q = urllib.parse.quote(f"name='{BACKUP_REMOTE_FILENAME}' and trashed=false")
    url = f"https://www.googleapis.com/drive/v3/files?spaces=appDataFolder&q={q}&fields=files(id,name,modifiedTime,size)"
    status, body = _http_request(url, headers={"Authorization": f"Bearer {access_token}"})
    if status != 200:
        return None
    files = json.loads(body.decode("utf-8")).get("files") or []
    return files[0]["id"] if files else None


def _upload_to_google_drive(access_token: str, raw_bytes: bytes, existing_file_id: Optional[str]) -> str:
    file_id = existing_file_id or _google_find_backup_file_id(access_token)
    if file_id:
        url = f"https://www.googleapis.com/upload/drive/v3/files/{file_id}?uploadType=media"
        status, body = _http_request(
            url,
            method="PATCH",
            headers={
                "Authorization": f"Bearer {access_token}",
                "Content-Type": "application/json",
            },
            data=raw_bytes,
            timeout=60,
        )
        if status in (200, 201):
            return json.loads(body.decode("utf-8")).get("id", file_id)

    # Create new file in Google Drive's private appDataFolder using multipart/related
    boundary = "minichat_drive_boundary_7f9a"
    metadata = json.dumps({"name": BACKUP_REMOTE_FILENAME, "parents": ["appDataFolder"]}).encode("utf-8")
    multipart_body = (
        f"--{boundary}\r\n"
        "Content-Type: application/json; charset=UTF-8\r\n\r\n"
    ).encode("utf-8") + metadata + (
        f"\r\n--{boundary}\r\n"
        "Content-Type: application/json\r\n\r\n"
    ).encode("utf-8") + raw_bytes + f"\r\n--{boundary}--\r\n".encode("utf-8")

    status, body = _http_request(
        "https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id",
        method="POST",
        headers={
            "Authorization": f"Bearer {access_token}",
            "Content-Type": f"multipart/related; boundary={boundary}",
        },
        data=multipart_body,
        timeout=60,
    )
    if status not in (200, 201):
        raise HTTPException(status_code=502, detail=f"Google Drive upload failed ({status}).")
    return json.loads(body.decode("utf-8"))["id"]


def _download_from_google_drive(access_token: str, existing_file_id: Optional[str]) -> bytes:
    file_id = existing_file_id or _google_find_backup_file_id(access_token)
    if not file_id:
        raise HTTPException(status_code=404, detail="No MiniChat backup found in your Google Drive yet.")
    url = f"https://www.googleapis.com/drive/v3/files/{file_id}?alt=media"
    status, body = _http_request(url, headers={"Authorization": f"Bearer {access_token}"}, timeout=60)
    if status == 404:
        file_id = _google_find_backup_file_id(access_token)
        if not file_id:
            raise HTTPException(status_code=404, detail="No MiniChat backup found in your Google Drive yet.")
        status, body = _http_request(
            f"https://www.googleapis.com/drive/v3/files/{file_id}?alt=media",
            headers={"Authorization": f"Bearer {access_token}"},
            timeout=60,
        )
    if status != 200:
        raise HTTPException(status_code=502, detail=f"Google Drive download failed ({status}).")
    return body


def _upload_to_onedrive(access_token: str, raw_bytes: bytes) -> str:
    url = f"https://graph.microsoft.com/v1.0/me/drive/special/approot:/{BACKUP_REMOTE_FILENAME}:/content"
    status, body = _http_request(
        url,
        method="PUT",
        headers={
            "Authorization": f"Bearer {access_token}",
            "Content-Type": "application/json",
        },
        data=raw_bytes,
        timeout=60,
    )
    if status not in (200, 201):
        raise HTTPException(status_code=502, detail=f"OneDrive upload failed ({status}).")
    return json.loads(body.decode("utf-8")).get("id", BACKUP_REMOTE_FILENAME)


def _download_from_onedrive(access_token: str) -> bytes:
    url = f"https://graph.microsoft.com/v1.0/me/drive/special/approot:/{BACKUP_REMOTE_FILENAME}:/content"
    status, body = _http_request(url, headers={"Authorization": f"Bearer {access_token}"}, timeout=60)
    if status == 404:
        raise HTTPException(status_code=404, detail="No MiniChat backup found in your OneDrive yet.")
    if status != 200:
        raise HTTPException(status_code=502, detail=f"OneDrive download failed ({status}).")
    return body


def _upload_to_dropbox(access_token: str, raw_bytes: bytes) -> str:
    api_arg = json.dumps({"path": f"/{BACKUP_REMOTE_FILENAME}", "mode": "overwrite", "mute": True})
    status, body = _http_request(
        "https://content.dropboxapi.com/2/files/upload",
        method="POST",
        headers={
            "Authorization": f"Bearer {access_token}",
            "Content-Type": "application/octet-stream",
            "Dropbox-API-Arg": api_arg,
        },
        data=raw_bytes,
        timeout=60,
    )
    if status != 200:
        raise HTTPException(status_code=502, detail=f"Dropbox upload failed ({status}).")
    return json.loads(body.decode("utf-8")).get("id", f"/{BACKUP_REMOTE_FILENAME}")


def _download_from_dropbox(access_token: str) -> bytes:
    api_arg = json.dumps({"path": f"/{BACKUP_REMOTE_FILENAME}"})
    status, body = _http_request(
        "https://content.dropboxapi.com/2/files/download",
        method="POST",
        headers={
            "Authorization": f"Bearer {access_token}",
            "Dropbox-API-Arg": api_arg,
        },
        data=b"",
        timeout=60,
    )
    if status == 409:
        raise HTTPException(status_code=404, detail="No MiniChat backup found in your Dropbox yet.")
    if status != 200:
        raise HTTPException(status_code=502, detail=f"Dropbox download failed ({status}).")
    return body


@router.get("/status")
def get_cloud_backup_status(
    current_user: models.UserAccount = Depends(auth.get_current_user),
    db: Session = Depends(database.get_db),
):
    """Return connection & server configuration status for each cloud backup provider."""
    conns = (
        db.query(models.CloudBackupConnection)
        .filter_by(user_id=current_user.id)
        .all()
    )
    by_provider = {c.provider: c for c in conns}

    providers: Dict[str, Any] = {}
    for p in SUPPORTED_OAUTH_PROVIDERS:
        conn = by_provider.get(p)
        providers[p] = {
            "configured": _is_provider_configured(p),
            "connected": bool(conn and (conn.access_token or conn.refresh_token)),
            "account_email": conn.account_email if conn else None,
            "account_name": conn.account_name if conn else None,
            "has_remote_backup": bool(conn and conn.remote_file_id),
            "last_synced_at": conn.last_synced_at.isoformat() if (conn and conn.last_synced_at) else None,
        }

    providers["icloud"] = {
        "configured": True,
        "connected": False,
        "native_ios_only": True,
        "account_email": current_user.email,
        "account_name": current_user.full_name,
        "has_remote_backup": False,
        "last_synced_at": None,
    }
    return {"providers": providers}


@router.get("/connect/{provider}")
def get_cloud_connect_url(
    provider: str,
    return_url: str = Query(default="minichat://cloud-backup-connected"),
    current_user: models.UserAccount = Depends(auth.get_current_user),
):
    """Generate the real OAuth 2.0 sign-in URL for Google Drive, OneDrive, or Dropbox."""
    if provider not in SUPPORTED_OAUTH_PROVIDERS:
        raise HTTPException(status_code=400, detail=f"Unsupported provider: {provider}")

    cfg = _provider_config(provider)
    if not cfg["client_id"] or not cfg["client_secret"]:
        env_prefix = {
            "google_drive": "GOOGLE_OAUTH_CLIENT_ID / GOOGLE_OAUTH_CLIENT_SECRET",
            "onedrive": "MICROSOFT_OAUTH_CLIENT_ID / MICROSOFT_OAUTH_CLIENT_SECRET",
            "dropbox": "DROPBOX_OAUTH_CLIENT_ID / DROPBOX_OAUTH_CLIENT_SECRET",
        }[provider]
        raise HTTPException(
            status_code=503,
            detail=f"{provider} OAuth is not configured on the server yet. Add {env_prefix} to backend/.env.",
        )

    state = jwt.encode(
        {
            "uid": str(current_user.id),
            "provider": provider,
            "return_url": return_url,
            "exp": datetime.now(timezone.utc) + timedelta(minutes=15),
        },
        auth.SECRET_KEY,
        algorithm=auth.ALGORITHM,
    )

    params: Dict[str, str] = {
        "client_id": cfg["client_id"],
        "redirect_uri": cfg["redirect_uri"],
        "response_type": "code",
        "state": state,
    }
    if cfg["scope"]:
        params["scope"] = cfg["scope"]
    if provider == "google_drive":
        params["access_type"] = "offline"
        params["prompt"] = "consent"
    elif provider == "dropbox":
        params["token_access_type"] = "offline"

    auth_url = f"{cfg['auth_url']}?{urllib.parse.urlencode(params)}"
    return {"auth_url": auth_url, "provider": provider}


@router.get("/callback/{provider}")
def cloud_oauth_callback(
    provider: str,
    code: Optional[str] = None,
    state: Optional[str] = None,
    error: Optional[str] = None,
    db: Session = Depends(database.get_db),
):
    """OAuth 2.0 callback: exchanges authorization code, stores encrypted tokens, redirects to app."""
    if error:
        return HTMLResponse(f"<h3>Cloud connection cancelled: {error}</h3>", status_code=400)
    if not code or not state:
        raise HTTPException(status_code=400, detail="Missing OAuth code or state.")

    try:
        state_data = jwt.decode(state, auth.SECRET_KEY, algorithms=[auth.ALGORITHM])
        user_id = UUID(state_data["uid"])
        return_url = str(state_data.get("return_url") or "minichat://cloud-backup-connected")
    except (JWTError, ValueError, KeyError):
        raise HTTPException(status_code=400, detail="Invalid or expired OAuth state.")

    cfg = _provider_config(provider)
    form = {
        "client_id": cfg["client_id"],
        "client_secret": cfg["client_secret"],
        "code": code,
        "redirect_uri": cfg["redirect_uri"],
        "grant_type": "authorization_code",
    }
    status, body = _http_request(
        cfg["token_url"],
        method="POST",
        headers={"Content-Type": "application/x-www-form-urlencoded"},
        data=urllib.parse.urlencode(form).encode("utf-8"),
    )
    if status != 200:
        raise HTTPException(status_code=400, detail=f"OAuth token exchange failed ({status}).")

    token_data = json.loads(body.decode("utf-8"))
    access_token = token_data.get("access_token")
    refresh_token = token_data.get("refresh_token")
    expires_in = int(token_data.get("expires_in") or 3500)
    now = datetime.now(timezone.utc)

    account_email, account_name = _fetch_cloud_profile(provider, access_token)

    conn = (
        db.query(models.CloudBackupConnection)
        .filter_by(user_id=user_id, provider=provider)
        .first()
    )
    if not conn:
        conn = models.CloudBackupConnection(user_id=user_id, provider=provider)
        db.add(conn)

    conn.access_token = access_token
    if refresh_token:
        conn.refresh_token = refresh_token
    conn.expires_at = now + timedelta(seconds=expires_in)
    conn.account_email = account_email or conn.account_email
    conn.account_name = account_name or conn.account_name
    conn.updated_at = now

    # Also update UserBackupSetting so the app reflects the newly connected cloud account
    setting = db.query(models.UserBackupSetting).filter_by(user_id=user_id).first()
    if setting:
        setting.provider = provider
        if conn.account_email:
            setting.account_label = conn.account_email
        setting.updated_at = now

    db.commit()

    sep = "&" if "?" in return_url else "?"
    qs = urllib.parse.urlencode(
        {
            "provider": provider,
            "connected": "true",
            "email": conn.account_email or "",
        }
    )
    return RedirectResponse(url=f"{return_url}{sep}{qs}")


@router.delete("/disconnect/{provider}")
def disconnect_cloud_provider(
    provider: str,
    current_user: models.UserAccount = Depends(auth.get_current_user),
    db: Session = Depends(database.get_db),
):
    db.query(models.CloudBackupConnection).filter_by(
        user_id=current_user.id,
        provider=provider,
    ).delete(synchronize_session=False)
    db.commit()
    return {"ok": True, "provider": provider}


@router.post("/upload/{provider}")
def upload_backup_direct_to_cloud(
    provider: str,
    payload: Dict[str, Any],
    current_user: models.UserAccount = Depends(auth.get_current_user),
    db: Session = Depends(database.get_db),
):
    """Upload the encrypted backup envelope directly into the user's real cloud account."""
    if provider not in SUPPORTED_OAUTH_PROVIDERS:
        raise HTTPException(status_code=400, detail=f"Unsupported cloud provider: {provider}")

    conn = (
        db.query(models.CloudBackupConnection)
        .filter_by(user_id=current_user.id, provider=provider)
        .first()
    )
    if not conn or not (conn.access_token or conn.refresh_token):
        raise HTTPException(
            status_code=401,
            detail=f"Please connect your {provider.replace('_', ' ').title()} account first.",
        )

    envelope = payload.get("envelope")
    if not isinstance(envelope, dict):
        raise HTTPException(status_code=400, detail="Missing backup envelope.")

    raw_bytes = json.dumps(envelope).encode("utf-8")
    access_token = _ensure_fresh_access_token(conn, db)

    if provider == "google_drive":
        remote_id = _upload_to_google_drive(access_token, raw_bytes, conn.remote_file_id)
    elif provider == "onedrive":
        remote_id = _upload_to_onedrive(access_token, raw_bytes)
    else:
        remote_id = _upload_to_dropbox(access_token, raw_bytes)

    now = datetime.now(timezone.utc)
    conn.remote_file_id = remote_id
    conn.last_synced_at = now
    conn.updated_at = now

    setting = db.query(models.UserBackupSetting).filter_by(user_id=current_user.id).first()
    if setting:
        setting.provider = provider
        if conn.account_email:
            setting.account_label = conn.account_email
        setting.last_backup_at = now
        setting.last_backup_size_bytes = len(raw_bytes)
        setting.last_backup_filename = BACKUP_REMOTE_FILENAME
        setting.updated_at = now

    db.commit()
    return {
        "ok": True,
        "provider": provider,
        "account_email": conn.account_email,
        "remote_file_id": remote_id,
        "size_bytes": len(raw_bytes),
        "synced_at": now.isoformat(),
    }


@router.get("/download/{provider}")
def download_backup_direct_from_cloud(
    provider: str,
    current_user: models.UserAccount = Depends(auth.get_current_user),
    db: Session = Depends(database.get_db),
):
    """Download the latest encrypted backup envelope directly from the user's real cloud account."""
    if provider not in SUPPORTED_OAUTH_PROVIDERS:
        raise HTTPException(status_code=400, detail=f"Unsupported cloud provider: {provider}")

    conn = (
        db.query(models.CloudBackupConnection)
        .filter_by(user_id=current_user.id, provider=provider)
        .first()
    )
    if not conn or not (conn.access_token or conn.refresh_token):
        raise HTTPException(
            status_code=401,
            detail=f"Please connect your {provider.replace('_', ' ').title()} account first.",
        )

    access_token = _ensure_fresh_access_token(conn, db)

    if provider == "google_drive":
        raw_bytes = _download_from_google_drive(access_token, conn.remote_file_id)
    elif provider == "onedrive":
        raw_bytes = _download_from_onedrive(access_token)
    else:
        raw_bytes = _download_from_dropbox(access_token)

    try:
        envelope = json.loads(raw_bytes.decode("utf-8"))
    except Exception:
        raise HTTPException(status_code=422, detail="Cloud backup file could not be parsed.")

    return {
        "ok": True,
        "provider": provider,
        "account_email": conn.account_email,
        "filename": BACKUP_REMOTE_FILENAME,
        "size_bytes": len(raw_bytes),
        "envelope": envelope,
    }
