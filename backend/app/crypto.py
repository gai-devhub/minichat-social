import base64
import os
import logging
from typing import Optional, Dict, Any

from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from cryptography.hazmat.primitives.kdf.hkdf import HKDF
from cryptography.hazmat.primitives import hashes
from sqlalchemy.types import TypeDecorator, Text
from sqlalchemy.dialects.postgresql import JSONB

logger = logging.getLogger(__name__)

# Cipher prefix identifying algorithm and version
CIPHER_PREFIX = "aes-gcm:v1:"
NONCE_LENGTH = 12  # Standard 96-bit nonce for AES-GCM


def _derive_key(secret: str, salt: bytes = b"minichat-aes-gcm-key-salt") -> bytes:
    """
    Derive a 256-bit (32-byte) key using HKDF-SHA256.
    """
    hkdf = HKDF(
        algorithm=hashes.SHA256(),
        length=32,
        salt=salt,
        info=b"minichat-message-encryption",
    )
    return hkdf.derive(secret.encode("utf-8"))


def get_aes_key() -> bytes:
    """
    Retrieve or derive the 256-bit AES encryption key.
    Checks AES_ENCRYPTION_KEY or CHAT_ENCRYPTION_KEY in environment.
    Falls back to deriving from SECRET_KEY via HKDF-SHA256.
    """
    env_key = os.getenv("AES_ENCRYPTION_KEY") or os.getenv("CHAT_ENCRYPTION_KEY")
    if env_key:
        env_key = env_key.strip()
        # If given as a 64-char hex string, decode directly
        if len(env_key) == 64:
            try:
                return bytes.fromhex(env_key)
            except ValueError:
                pass
        # If given as 32 raw bytes (or any other length), derive clean 32 bytes
        return _derive_key(env_key)

    # Fallback to derivation from SECRET_KEY
    jwt_secret = os.getenv("SECRET_KEY", os.getenv("JWT_SECRET_KEY", "your-super-secret-key-please-change-in-prod"))
    return _derive_key(jwt_secret)


_cached_key: Optional[bytes] = None
_cached_cipher: Optional[AESGCM] = None


def get_cipher() -> AESGCM:
    global _cached_key, _cached_cipher
    current_key = get_aes_key()
    if _cached_cipher is None or _cached_key != current_key:
        _cached_key = current_key
        _cached_cipher = AESGCM(current_key)
    return _cached_cipher


def encrypt_text(plaintext: Optional[str]) -> Optional[str]:
    """
    Encrypt plaintext string using AES-256-GCM.
    Returns format: 'aes-gcm:v1:<base64(12-byte nonce + ciphertext + 16-byte auth tag)>'
    """
    if plaintext is None or plaintext == "":
        return plaintext

    # Avoid double encryption
    if isinstance(plaintext, str) and plaintext.startswith(CIPHER_PREFIX):
        return plaintext

    try:
        cipher = get_cipher()
        nonce = os.urandom(NONCE_LENGTH)
        data = plaintext.encode("utf-8")
        ciphertext = cipher.encrypt(nonce, data, None)
        encoded = base64.b64encode(nonce + ciphertext).decode("ascii")
        return f"{CIPHER_PREFIX}{encoded}"
    except Exception as e:
        logger.error(f"Error encrypting text with AES-256-GCM: {e}")
        raise


def decrypt_text(ciphertext: Optional[str]) -> Optional[str]:
    """
    Decrypt an AES-256-GCM ciphertext.
    If the text is unencrypted (e.g., legacy messages without prefix),
    returns the original string safely for backwards compatibility.
    """
    if ciphertext is None or ciphertext == "":
        return ciphertext

    if not isinstance(ciphertext, str) or not ciphertext.startswith(CIPHER_PREFIX):
        # Legacy or plaintext message
        return ciphertext

    try:
        cipher = get_cipher()
        raw_b64 = ciphertext[len(CIPHER_PREFIX):]
        raw_data = base64.b64decode(raw_b64)
        if len(raw_data) < NONCE_LENGTH + 16:
            logger.warning("Ciphertext payload too short for AES-GCM.")
            return "[Encrypted Message]"
        nonce = raw_data[:NONCE_LENGTH]
        payload = raw_data[NONCE_LENGTH:]
        decrypted_bytes = cipher.decrypt(nonce, payload, None)
        return decrypted_bytes.decode("utf-8")
    except Exception as e:
        logger.warning(f"Error decrypting AES-256-GCM message: {e}")
        return "[Encrypted Message]"


def encrypt_snapshot(snapshot: Optional[Dict[str, Any]]) -> Optional[Dict[str, Any]]:
    """
    Encrypt the 'text' field inside a quoted reply snapshot dictionary
    before storing as JSONB in the database.
    """
    if not snapshot or not isinstance(snapshot, dict):
        return snapshot
    res = dict(snapshot)
    if "text" in res and isinstance(res["text"], str) and res["text"]:
        res["text"] = encrypt_text(res["text"])
    return res


def decrypt_snapshot(snapshot: Optional[Dict[str, Any]]) -> Optional[Dict[str, Any]]:
    """
    Decrypt the 'text' field inside a quoted reply snapshot dictionary
    when reading from JSONB in the database.
    """
    if not snapshot or not isinstance(snapshot, dict):
        return snapshot
    res = dict(snapshot)
    if "text" in res and isinstance(res["text"], str) and res["text"]:
        res["text"] = decrypt_text(res["text"])
    return res


class EncryptedText(TypeDecorator):
    """
    SQLAlchemy column type that transparently encrypts strings with
    AES-256-GCM on database write and decrypts them on read.
    """
    impl = Text
    cache_ok = True

    def process_bind_param(self, value, dialect):
        if value is None:
            return None
        from .security import sanitize_text
        return encrypt_text(sanitize_text(value))

    def process_result_value(self, value, dialect):
        if value is None:
            return None
        return decrypt_text(value)


class EncryptedJSONB(TypeDecorator):
    """
    SQLAlchemy column type for JSONB that encrypts message text in reply
    snapshots on database write and decrypts them on read.
    """
    impl = JSONB
    cache_ok = True

    def process_bind_param(self, value, dialect):
        if value is None:
            return None
        return encrypt_snapshot(value)

    def process_result_value(self, value, dialect):
        if value is None:
            return None
        return decrypt_snapshot(value)
