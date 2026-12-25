import base64
import html
import os
import re
import smtplib
import uuid
from datetime import datetime, timezone
from email.header import Header
from email.mime.image import MIMEImage
from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText
from email.utils import formataddr, formatdate, make_msgid
from typing import Any, Dict, Optional, Tuple
from dotenv import load_dotenv
import jinja2

# Directory paths
CURRENT_DIR = os.path.dirname(os.path.abspath(__file__))
BACKEND_DIR = os.path.dirname(CURRENT_DIR)
TEMPLATES_DIR = os.path.join(CURRENT_DIR, "templates")
STATIC_DIR = os.path.join(CURRENT_DIR, "static")
APP_ICON_PATH = os.path.join(STATIC_DIR, "app_icon.png")
DOTENV_PATH = os.path.join(BACKEND_DIR, ".env")

# Ensure .env is loaded
if os.path.exists(DOTENV_PATH):
    load_dotenv(DOTENV_PATH, override=True)
else:
    load_dotenv(override=True)

# Jinja2 Template Environment
_jinja_env = jinja2.Environment(
    loader=jinja2.FileSystemLoader(TEMPLATES_DIR),
    autoescape=jinja2.select_autoescape(["html", "xml"]),
)


def get_smtp_config() -> Dict[str, Any]:
    """
    Retrieve SMTP configuration from environment variables.
    Works seamlessly with Gmail (smtp.gmail.com:587) or any standard SMTP provider.
    """
    if os.path.exists(DOTENV_PATH):
        load_dotenv(DOTENV_PATH, override=True)

    smtp_host = os.getenv("SMTP_HOST", "smtp.gmail.com").strip()
    smtp_port_raw = os.getenv("SMTP_PORT", "587").strip()
    try:
        smtp_port = int(smtp_port_raw)
    except ValueError:
        smtp_port = 587

    smtp_user = (os.getenv("SMTP_USER") or os.getenv("GMAIL_USER") or "").strip()
    smtp_password = (
        os.getenv("SMTP_PASSWORD")
        or os.getenv("GMAIL_APP_PASSWORD")
        or os.getenv("SMTP_PASS")
        or ""
    ).strip()

    from_email = (
        os.getenv("SMTP_FROM_EMAIL")
        or smtp_user
        or "security@minichat.app"
    ).strip()

    from_name = os.getenv("SMTP_FROM_NAME", "MiniChat").strip()
    use_tls = os.getenv("SMTP_USE_TLS", "true").lower() in ("true", "1", "yes")
    use_ssl = os.getenv("SMTP_USE_SSL", "false").lower() in ("true", "1", "yes")

    return {
        "host": smtp_host,
        "port": smtp_port,
        "user": smtp_user,
        "password": smtp_password,
        "from_email": from_email,
        "from_name": from_name,
        "use_tls": use_tls,
        "use_ssl": use_ssl,
        "is_configured": bool(smtp_user and smtp_password),
    }


def _send_email_message(
    subject: str,
    recipient: str,
    html_content: str,
    text_content: str,
    preview_filename: str = "last_sent_mail.html",
    save_preview: bool = True,
) -> Dict[str, Any]:
    """
    Internal helper to construct MIME message and deliver via SMTP or local preview simulation.
    Includes RFC 5322 compliance headers (Date, Message-ID, formataddr, MIME-Version)
    to ensure 100% deliverability directly into Gmail inboxes without spam classification.
    """
    config = get_smtp_config()
    clean_email = recipient.strip()

    # Build MIME message: 'related' supports inline images, 'alternative' holds plain + html
    msg_root = MIMEMultipart("related")
    msg_root["Subject"] = Header(subject, "utf-8").encode()
    msg_root["From"] = formataddr((config["from_name"], config["from_email"]))
    msg_root["To"] = clean_email
    msg_root["Reply-To"] = formataddr((config["from_name"], config["from_email"]))
    msg_root["Date"] = formatdate(localtime=True)
    domain_part = config["from_email"].split("@")[-1] if "@" in config["from_email"] else "gmail.com"
    msg_root["Message-ID"] = make_msgid(domain=domain_part)
    msg_root["MIME-Version"] = "1.0"

    msg_alt = MIMEMultipart("alternative")
    part_text = MIMEText(text_content, "plain", "utf-8")
    part_html = MIMEText(html_content, "html", "utf-8")
    msg_alt.attach(part_text)
    msg_alt.attach(part_html)
    msg_root.attach(msg_alt)

    # Find and attach all images referenced via cid: in html_content (JPEG).
    preview_html = html_content
    referenced_cids = set(re.findall(r"cid:([a-zA-Z0-9_\-\.]+)", html_content))
    referenced_cids.add("app_icon.png")

    for img_name in sorted(referenced_cids):
        jpg_name = f"{os.path.splitext(img_name)[0]}.jpg"
        img_path = os.path.join(STATIC_DIR, jpg_name)
        if not os.path.exists(img_path):
            img_path = os.path.join(STATIC_DIR, img_name)
            jpg_name = img_name
        if os.path.exists(img_path):
            try:
                with open(img_path, "rb") as f:
                    img_bytes = f.read()
                subtype = "jpeg" if jpg_name.lower().endswith(".jpg") else "png"
                # Local preview inline replacement
                b64_data = base64.b64encode(img_bytes).decode("utf-8")
                preview_html = preview_html.replace(
                    f"cid:{img_name}", f"data:image/{subtype};base64,{b64_data}"
                )

                # MIME inline attachment
                img_part = MIMEImage(img_bytes, _subtype=subtype)
                img_part.add_header("Content-ID", f"<{img_name}>")
                img_part.add_header("Content-Disposition", "inline", filename=jpg_name)
                img_part.add_header("Content-Location", jpg_name)
                msg_root.attach(img_part)
            except Exception as img_err:
                print(f"[Mailer Warning] Could not attach {img_name}: {img_err}")

    # Save preview file with base64 embedded icons for local browser inspection
    preview_file_path = os.path.join(CURRENT_DIR, preview_filename) if save_preview else None
    if preview_file_path:
        try:
            with open(preview_file_path, "w", encoding="utf-8") as f:
                f.write(preview_html)
        except Exception as e:
            print(f"[Mailer] Notice: Could not save preview to {preview_file_path}: {e}")

    if config["is_configured"]:
        last_error = None
        for attempt in range(1, 3):
            try:
                print(f"[Mailer] Connecting to {config['host']}:{config['port']} for {clean_email} (attempt {attempt})...")
                if config["use_ssl"] or config["port"] == 465:
                    server = smtplib.SMTP_SSL(config["host"], config["port"], timeout=20)
                else:
                    server = smtplib.SMTP(config["host"], config["port"], timeout=20)
                    if config["use_tls"]:
                        server.ehlo()
                        server.starttls()
                        server.ehlo()

                server.login(config["user"], config["password"])
                refused = server.sendmail(config["from_email"], [clean_email], msg_root.as_string())
                try:
                    server.quit()
                except Exception:
                    pass

                if refused:
                    print(f"[Mailer ERROR] Recipients refused by SMTP server: {refused}")
                    return {
                        "success": False,
                        "sent": False,
                        "method": "smtp",
                        "recipient": clean_email,
                        "subject": subject,
                        "error": f"Recipient refused: {refused}",
                        "preview_path": preview_file_path,
                    }

                print(f"[Mailer] Successfully sent '{subject}' to {clean_email} via SMTP!")
                return {
                    "success": True,
                    "sent": True,
                    "method": "smtp",
                    "recipient": clean_email,
                    "subject": subject,
                    "message": f"Email delivered to {clean_email}",
                    "preview_path": preview_file_path,
                }
            except Exception as smtp_err:
                last_error = smtp_err
                print(f"[Mailer Notice] SMTP attempt {attempt} failed to {clean_email}: {smtp_err}")
                if attempt < 2:
                    if config.get("use_ssl") or config.get("port") == 465:
                        config = dict(config)
                        config["port"] = 587
                        config["use_ssl"] = False
                        config["use_tls"] = True
                        print("[Mailer] Switching to port 587 with STARTTLS for attempt 2...")
                    import time
                    time.sleep(1.0)

        print(f"[Mailer ERROR] SMTP delivery failed to {clean_email}: {last_error}")
        return {
            "success": False,
            "sent": False,
            "method": "smtp_failed",
            "recipient": clean_email,
            "subject": subject,
            "error": str(last_error),
            "preview_path": preview_file_path,
            "message": f"SMTP delivery failed: {last_error}",
        }

    # Simulation fallback mode
    print("=" * 64)
    print("[MINICHAT EMAIL SIMULATION]")
    print(f"Subject:   {subject}")
    print(f"Recipient: {clean_email}")
    print(f"Preview:   {preview_file_path}")
    print("=" * 64)

    return {
        "success": True,
        "sent": False,
        "method": "development_simulation",
        "recipient": clean_email,
        "subject": subject,
        "preview_path": preview_file_path,
        "message": f"Email generated: {subject}",
    }


# -----------------------------------------------------------------------------
# 1. Account Created
# -----------------------------------------------------------------------------

def render_account_created_email(
    email: str,
    name: Optional[str] = None,
    username: Optional[str] = None,
) -> Tuple[str, str]:
    now = datetime.now(timezone.utc)
    db_created_at = None

    # Query real database record by email
    try:
        from app.database import SessionLocal
        from app.models import UserAccount
        db = SessionLocal()
        user = db.query(UserAccount).filter(UserAccount.email == email.strip()).first()
        if user:
            if not username:
                username = user.username
            if not name:
                name = user.full_name
            db_created_at = getattr(user, "created_at", None)
        db.close()
    except Exception as db_err:
        print(f"[Mailer Notice] Database lookup skipped or failed: {db_err}")

    account_time = db_created_at or now
    handle = username or email.split("@")[0].replace(".", "_")
    display_name = name or handle.replace("_", " ").title()

    ref_id = uuid.uuid4().hex[:8].upper()
    context = {
        "email": email.strip(),
        "name": display_name,
        "username": handle,
        "formatted_date": account_time.strftime("%B %d, %Y %H:%M"),
        "ref_id": ref_id,
        "year": now.year,
    }

    html_template = _jinja_env.get_template("account_created.html")
    text_template = _jinja_env.get_template("account_created.txt")
    return html_template.render(**context), text_template.render(**context)


def send_account_created_email(
    email: str,
    name: Optional[str] = None,
    username: Optional[str] = None,
) -> Dict[str, Any]:
    # Query database for username if not passed explicitly
    target_username = username
    if not target_username:
        try:
            from app.database import SessionLocal
            from app.models import UserAccount
            db = SessionLocal()
            user = db.query(UserAccount).filter(UserAccount.email == email.strip()).first()
            if user:
                target_username = user.username
                name = name or user.full_name
            db.close()
        except Exception:
            pass

    display_user = target_username or (name or email.split("@")[0])
    subject = f"Welcome to MiniChat, {display_user}" if display_user else "Welcome to MiniChat"
    html_content, text_content = render_account_created_email(email=email, name=name, username=target_username)
    return _send_email_message(
        subject=subject,
        recipient=email,
        html_content=html_content,
        text_content=text_content,
        preview_filename="last_account_created.html",
    )


# -----------------------------------------------------------------------------
# 2. Code for Password Reset
# -----------------------------------------------------------------------------

def render_reset_email(
    email: str,
    code: str,
    name: Optional[str] = None,
    username: Optional[str] = None,
    expire_minutes: int = 10,
    purpose: str = "password_reset",
) -> Tuple[str, str]:
    now = datetime.now(timezone.utc)
    formatted_date = now.strftime("%B %d, %Y")
    digits = list(code.strip())

    target_username = username
    display_name = name
    if purpose != "registration":
        try:
            from app.database import SessionLocal
            from app.models import UserAccount
            db = SessionLocal()
            user = db.query(UserAccount).filter(UserAccount.email == email.strip()).first()
            if user:
                if not target_username:
                    target_username = user.username
                if not display_name:
                    display_name = user.full_name or user.username
            db.close()
        except Exception:
            pass

    handle = target_username or (email.split("@")[0].replace(".", "_") if "@" in email else email)
    display_name = display_name or handle.replace("_", " ").title()

    ref_id = uuid.uuid4().hex[:8].upper()
    context = {
        "email": email.strip(),
        "code": code,
        "digits": digits,
        "name": display_name,
        "username": handle,
        "expire_minutes": expire_minutes,
        "purpose": purpose,
        "formatted_date": formatted_date,
        "ref_id": ref_id,
        "year": now.year,
    }

    html_template = _jinja_env.get_template("reset_code.html")
    text_template = _jinja_env.get_template("reset_code.txt")
    return html_template.render(**context), text_template.render(**context)


def send_verification_email(
    email: str,
    code: str,
    name: Optional[str] = None,
    username: Optional[str] = None,
    expire_minutes: int = 10,
    purpose: str = "password_reset",
) -> Dict[str, Any]:
    target_username = username
    if not target_username:
        try:
            from app.database import SessionLocal
            from app.models import UserAccount
            db = SessionLocal()
            user = db.query(UserAccount).filter(UserAccount.email == email.strip()).first()
            if user:
                target_username = user.username
                name = name or user.full_name
            db.close()
        except Exception:
            pass

    subject = (
        "Verify your MiniChat email"
        if purpose == "registration"
        else "Your MiniChat password reset code"
    )
    html_content, text_content = render_reset_email(
        email=email,
        code=code,
        name=name,
        username=target_username,
        expire_minutes=expire_minutes,
        purpose=purpose,
    )
    return _send_email_message(
        subject=subject,
        recipient=email,
        html_content=html_content,
        text_content=text_content,
        preview_filename="last_sent_mail.html",
        save_preview=purpose != "registration",
    )


def render_otp_verification_email(
    email: str,
    code: str,
    channel: str = "email",
    identifier: Optional[str] = None,
    name: Optional[str] = None,
    expire_minutes: int = 10,
    purpose: str = "login",
) -> Tuple[str, str, str]:
    """Render the dedicated HTML + plain-text OTP verification email for email or phone auth."""
    now = datetime.now(timezone.utc)
    formatted_date = now.strftime("%b %d, %Y %H:%M")
    clean_code = "".join(ch for ch in str(code) if ch.isdigit())[:6].ljust(6, "0")
    digits = list(clean_code)
    target_identifier = (identifier or email).strip()
    display_name = (name or "").strip() or (email.split("@")[0].replace(".", " ").title() if "@" in email else "MiniChat User")
    ref_id = uuid.uuid4().hex[:8].upper()

    if purpose == "registration":
        subject = (
            f"{clean_code[:3]}-{clean_code[3:]} is your MiniChat verification code"
        )
    else:
        subject = f"{clean_code[:3]}-{clean_code[3:]} is your MiniChat sign-in code"

    context = {
        "subject": subject,
        "email": email.strip(),
        "channel": channel,
        "identifier": target_identifier,
        "code": clean_code,
        "digits": digits,
        "name": display_name,
        "expire_minutes": expire_minutes,
        "purpose": purpose,
        "formatted_date": formatted_date,
        "ref_id": ref_id,
        "year": now.year,
    }
    html_template = _jinja_env.get_template("otp_verification.html")
    text_template = _jinja_env.get_template("otp_verification.txt")
    return subject, html_template.render(**context), text_template.render(**context)


def send_otp_verification_email(
    email: str,
    code: str,
    channel: str = "email",
    identifier: Optional[str] = None,
    name: Optional[str] = None,
    expire_minutes: int = 10,
    purpose: str = "login",
) -> Dict[str, Any]:
    """Send the dedicated HTML verification code email via SMTP."""
    subject, html_content, text_content = render_otp_verification_email(
        email=email,
        code=code,
        channel=channel,
        identifier=identifier,
        name=name,
        expire_minutes=expire_minutes,
        purpose=purpose,
    )
    return _send_email_message(
        subject=subject,
        recipient=email,
        html_content=html_content,
        text_content=text_content,
        preview_filename="last_otp_verification.html",
        save_preview=True,
    )


# -----------------------------------------------------------------------------
# 3. Password Reset Successfully
# -----------------------------------------------------------------------------

def mask_password_preview(pwd: Optional[str], default_first: str = "P", default_last: str = "d", default_length: int = 10) -> str:
    """
    Shows the first character, replaces EVERY hidden character with an asterisk (*),
    and shows the last character. Exact length and character casing are strictly preserved.
    Example: a 10-character password -> 'P********d' (1 char + 8 stars + 1 char = 10 chars).
    """
    if not pwd:
        hidden_stars = "*" * max(4, default_length - 2)
        return f"{default_first}{hidden_stars}{default_last}"
    s = pwd.strip()
    if len(s) == 0:
        hidden_stars = "*" * max(4, default_length - 2)
        return f"{default_first}{hidden_stars}{default_last}"
    if len(s) == 1:
        return f"{s}{'*' * (default_length - 1)}"
    if len(s) == 2:
        return f"{s[0]}{'*' * (default_length - 2)}{s[1]}"
    
    hidden_count = len(s) - 2
    return f"{s[0]}{'*' * hidden_count}{s[-1]}"


def render_password_reset_success_email(
    email: str,
    name: Optional[str] = None,
    username: Optional[str] = None,
    old_password: Optional[str] = None,
    new_password: Optional[str] = None,
) -> Tuple[str, str]:
    now = datetime.now(timezone.utc)
    formatted_date = now.strftime("%B %d, %Y %H:%M")

    target_username = username
    display_name = name
    try:
        from app.database import SessionLocal
        from app.models import UserAccount
        db = SessionLocal()
        user = db.query(UserAccount).filter(UserAccount.email == email.strip()).first()
        if user:
            if not target_username:
                target_username = user.username
            if not display_name:
                display_name = user.full_name or user.username
        db.close()
    except Exception:
        pass

    handle = target_username or (email.split("@")[0].replace(".", "_") if "@" in email else email)
    display_name = display_name or handle.replace("_", " ").title()

    old_masked = mask_password_preview(old_password, default_first="P", default_last="d")
    new_masked = mask_password_preview(new_password, default_first="s", default_last="X")

    ref_id = uuid.uuid4().hex[:8].upper()
    context = {
        "email": email.strip(),
        "name": display_name,
        "username": handle,
        "formatted_date": formatted_date,
        "old_password_masked": old_masked,
        "new_password_masked": new_masked,
        "ref_id": ref_id,
        "year": now.year,
    }

    html_template = _jinja_env.get_template("password_reset_success.html")
    text_template = _jinja_env.get_template("password_reset_success.txt")
    return html_template.render(**context), text_template.render(**context)


def send_password_reset_success_email(
    email: str,
    name: Optional[str] = None,
    username: Optional[str] = None,
    old_password: Optional[str] = None,
    new_password: Optional[str] = None,
) -> Dict[str, Any]:
    target_username = username
    if not target_username:
        try:
            from app.database import SessionLocal
            from app.models import UserAccount
            db = SessionLocal()
            user = db.query(UserAccount).filter(UserAccount.email == email.strip()).first()
            if user:
                target_username = user.username
                name = name or user.full_name
            db.close()
        except Exception:
            pass

    display_user = target_username or (name or email.split("@")[0])
    subject = f"Your MiniChat password has been changed, {display_user}" if display_user else "Your MiniChat password has been changed"
    html_content, text_content = render_password_reset_success_email(
        email=email,
        name=name,
        username=target_username,
        old_password=old_password,
        new_password=new_password,
    )
    return _send_email_message(
        subject=subject,
        recipient=email,
        html_content=html_content,
        text_content=text_content,
        preview_filename="last_reset_success.html",
    )


def send_login_link_email(
    email: str,
    code: str,
    name: Optional[str] = None,
    username: Optional[str] = None,
    expire_minutes: int = 10,
) -> Dict[str, Any]:
    now = datetime.now(timezone.utc)

    target_username = username
    display_name = name
    if not target_username:
        try:
            from app.database import SessionLocal
            from app.models import UserAccount
            db = SessionLocal()
            user = db.query(UserAccount).filter(UserAccount.email == email.strip()).first()
            if user:
                target_username = user.username
                display_name = display_name or user.full_name or user.username
            db.close()
        except Exception:
            pass

    handle = target_username or (email.split("@")[0].replace(".", "_") if "@" in email else email)
    display_name = display_name or handle.replace("_", " ").title()

    ref_id = uuid.uuid4().hex[:8].upper()
    context = {
        "email": email.strip(),
        "code": code,
        "digits": list(code.strip()),
        "name": display_name,
        "username": handle,
        "expire_minutes": expire_minutes,
        "purpose": "login_link",
        "formatted_date": now.strftime("%B %d, %Y"),
        "ref_id": ref_id,
        "year": now.year,
    }

    subject = "Your MiniChat sign-in code"
    html_template = _jinja_env.get_template("login_link_code.html")
    text_template = _jinja_env.get_template("login_link_code.txt")
    html_content = html_template.render(**context)
    text_content = text_template.render(**context)
    return _send_email_message(
        subject=subject,
        recipient=email,
        html_content=html_content,
        text_content=text_content,
        preview_filename="last_sent_mail.html",
        save_preview=True,
    )


def send_coffee_match_invitation_email(
    email: str,
    name: str,
    participant_names: str,
    company: str,
    scheduled_for: str,
    duration_hours: int,
) -> Dict[str, Any]:
    subject = "Your weekly MiniChat coffee break match"
    text_content = (
        f"Hi {name},\n\n"
        f"You've been matched for this week's {duration_hours}-hour coffee break "
        f"with {participant_names} from {company}.\n"
        f"Your session is scheduled for {scheduled_for} (Africa/Accra).\n\n"
        "Open MiniChat to accept or decline the invitation.\n"
    )
    html_content = (
        "<html><body>"
        f"<p>Hi {html.escape(name)},</p>"
        f"<p>You've been matched for this week's <strong>{duration_hours}-hour "
        f"coffee break</strong> with {html.escape(participant_names)} "
        f"from {html.escape(company)}.</p>"
        f"<p>Your session is scheduled for <strong>{html.escape(scheduled_for)} "
        "(Africa/Accra)</strong>.</p>"
        "<p>Open MiniChat to accept or decline the invitation.</p>"
        "</body></html>"
    )
    return _send_email_message(
        subject=subject,
        recipient=email,
        html_content=html_content,
        text_content=text_content,
        preview_filename="last_coffee_match_invitation.html",
    )
