"""Simple email-based OTP authentication supporting Supabase Auth, SMTP, and honest local preview."""

from datetime import datetime, timedelta, timezone
from email.message import EmailMessage
import hashlib
import logging
import secrets
import smtplib
from typing import Any, Dict, Optional, Tuple
import httpx
import jwt
from sqlalchemy.orm import Session

from backend.config import get_settings
from backend.models import AuthSession, EmailOtpCode
from backend.utils.validators import ensure_utc

logger = logging.getLogger(__name__)

RESEND_COOLDOWN_SECONDS = 30
MAX_OTP_ATTEMPTS = 5


def _hash_code(code: str, salt: str) -> str:
    return hashlib.sha256(f"{salt}:{code}".encode("utf-8")).hexdigest()


def _send_smtp_email(recipient: str, code: str, expiry_minutes: int) -> None:
    cfg = get_settings()
    msg = EmailMessage()
    msg["Subject"] = "Your STELLARIS Verification Code"
    msg["From"] = cfg.smtp_from_email
    msg["To"] = recipient
    msg.set_content(
        f"STELLARIS — Into the Infinity.\n\n"
        f"Your one-time verification code is: {code}\n\n"
        f"This code expires in {expiry_minutes} minutes. If you did not request it, you can ignore this email.\n"
    )
    msg.add_alternative(
        f"""\
<!DOCTYPE html>
<html>
  <body style="background:#03050d;color:#f1f5f9;font-family:Arial,sans-serif;padding:32px;">
    <div style="max-width:440px;margin:0 auto;border:1px solid rgba(148,163,184,0.22);border-radius:12px;padding:28px;background:#080d1e;">
      <div style="font-size:13px;letter-spacing:0.22em;color:#cbd5e1;margin-bottom:4px;">STELLARIS</div>
      <div style="font-style:italic;color:#94a3b8;font-size:14px;margin-bottom:22px;">Into the Infinity.</div>
      <p style="font-size:14px;color:#e2e8f0;margin-bottom:18px;">Use this verification code to continue to your observatory:</p>
      <div style="font-size:28px;letter-spacing:0.3em;font-weight:700;color:#ffffff;padding:14px 18px;border:1px solid rgba(148,163,184,0.3);border-radius:8px;text-align:center;background:#03060f;">
        {code}
      </div>
      <p style="font-size:12px;color:#64748b;margin-top:18px;">This code expires in {expiry_minutes} minutes.</p>
    </div>
  </body>
</html>
""",
        subtype="html",
    )

    with smtplib.SMTP(cfg.smtp_host, cfg.smtp_port, timeout=12) as server:
        if cfg.smtp_use_tls:
            server.starttls()
        if cfg.smtp_username and cfg.smtp_password:
            server.login(cfg.smtp_username, cfg.smtp_password)
        server.send_message(msg)


def _issue_session(db: Session, email: str, provider: str) -> Tuple[str, AuthSession]:
    cfg = get_settings()
    now = datetime.now(timezone.utc)
    expires_at = now + timedelta(days=cfg.stellaris_session_days)
    jti = secrets.token_hex(16)

    session_row = AuthSession(
        email=email,
        token_jti=jti,
        provider=provider,
        revoked=False,
        expires_at=expires_at,
        created_at=now,
    )
    db.add(session_row)
    db.commit()
    db.refresh(session_row)

    token = jwt.encode(
        {
            "sub": email,
            "jti": jti,
            "provider": provider,
            "iat": int(now.timestamp()),
            "exp": int(expires_at.timestamp()),
        },
        cfg.stellaris_jwt_secret,
        algorithm="HS256",
    )
    return token, session_row


def get_auth_provider_mode() -> str:
    cfg = get_settings()
    if cfg.supabase_url and cfg.supabase_anon_key:
        return "supabase"
    if cfg.smtp_host:
        return "smtp"
    return "local_preview"


async def request_email_otp(db: Session, email: str) -> Dict[str, Any]:
    """Send an email verification code via Supabase, SMTP, or honest local dev preview."""
    cfg = get_settings()
    now = datetime.now(timezone.utc)

    # Resend cooldown check
    latest = (
        db.query(EmailOtpCode)
        .filter(EmailOtpCode.email == email)
        .order_by(EmailOtpCode.created_at.desc())
        .first()
    )
    if latest:
        age = (now - ensure_utc(latest.created_at)).total_seconds()
        if age < RESEND_COOLDOWN_SECONDS:
            wait = int(RESEND_COOLDOWN_SECONDS - age) + 1
            raise ValueError(f"Please wait {wait} seconds before requesting another code.")

    mode = get_auth_provider_mode()

    if mode == "supabase":
        url = f"{cfg.supabase_url.rstrip('/')}/auth/v1/otp"
        headers = {"apikey": cfg.supabase_anon_key, "Content-Type": "application/json"}
        async with httpx.AsyncClient(timeout=12.0) as client:
            resp = await client.post(url, headers=headers, json={"email": email, "create_user": True})
        if resp.status_code >= 400:
            logger.warning("Supabase OTP error (%s): %s", resp.status_code, resp.text)
            raise RuntimeError("Could not send verification email via Supabase Auth. Please check your configuration.")
        return {
            "status": "sent",
            "email": email,
            "delivery_mode": "supabase",
            "message": f"A verification email has been sent to {email}.",
            "cooldown_seconds": RESEND_COOLDOWN_SECONDS,
        }

    # Generate cryptographically secure 6-digit OTP
    code = f"{secrets.randbelow(1_000_000):06d}"
    salt = secrets.token_hex(16)
    expires_at = now + timedelta(minutes=cfg.stellaris_otp_expiry_minutes)

    # Invalidate older unconsumed codes for this email
    db.query(EmailOtpCode).filter(EmailOtpCode.email == email, EmailOtpCode.consumed.is_(False)).update(
        {"consumed": True}
    )

    db.add(
        EmailOtpCode(
            email=email,
            code_hash=_hash_code(code, salt),
            salt=salt,
            attempts=0,
            consumed=False,
            expires_at=expires_at,
            created_at=now,
        )
    )
    db.commit()

    if mode == "smtp":
        try:
            _send_smtp_email(email, code, cfg.stellaris_otp_expiry_minutes)
        except Exception as exc:
            logger.error("SMTP delivery failed for %s: %s", email, exc)
            raise RuntimeError("Failed to deliver verification email via SMTP. Please try again later.") from exc
        return {
            "status": "sent",
            "email": email,
            "delivery_mode": "smtp",
            "message": f"A 6-digit verification code has been sent to {email}.",
            "cooldown_seconds": RESEND_COOLDOWN_SECONDS,
        }

    # Honest local preview mode when neither Supabase nor SMTP is configured
    logger.info("[STELLARIS AUTH — LOCAL PREVIEW] Verification code for %s: %s", email, code)
    return {
        "status": "sent",
        "email": email,
        "delivery_mode": "local_preview",
        "preview_code": code,
        "message": (
            "No external email provider (Supabase/SMTP) is configured yet. "
            "Use the local preview verification code below to test sign-in."
        ),
        "cooldown_seconds": RESEND_COOLDOWN_SECONDS,
    }


async def verify_email_otp(db: Session, email: str, code: str) -> Dict[str, Any]:
    """Verify OTP code and issue an authenticated persistent session."""
    cfg = get_settings()
    now = datetime.now(timezone.utc)
    mode = get_auth_provider_mode()

    if mode == "supabase":
        url = f"{cfg.supabase_url.rstrip('/')}/auth/v1/verify"
        headers = {"apikey": cfg.supabase_anon_key, "Content-Type": "application/json"}
        async with httpx.AsyncClient(timeout=12.0) as client:
            resp = await client.post(
                url,
                headers=headers,
                json={"type": "email", "email": email, "token": code},
            )
        if resp.status_code >= 400:
            raise ValueError("Invalid or expired verification code.")
        token, session_row = _issue_session(db, email=email, provider="supabase")
        return {
            "token": token,
            "user": {
                "email": session_row.email,
                "provider": session_row.provider,
                "session_expires_at": ensure_utc(session_row.expires_at).isoformat(),
            },
        }

    otp_row = (
        db.query(EmailOtpCode)
        .filter(EmailOtpCode.email == email, EmailOtpCode.consumed.is_(False))
        .order_by(EmailOtpCode.created_at.desc())
        .first()
    )
    if not otp_row:
        raise ValueError("No active verification code found. Please request a new code.")

    if now > ensure_utc(otp_row.expires_at):
        otp_row.consumed = True
        db.commit()
        raise ValueError("This verification code has expired. Please request a new code.")

    if otp_row.attempts >= MAX_OTP_ATTEMPTS:
        otp_row.consumed = True
        db.commit()
        raise ValueError("Too many incorrect attempts. Please request a new code.")

    expected_hash = _hash_code(code.strip(), otp_row.salt)
    if not secrets.compare_digest(expected_hash, otp_row.code_hash):
        otp_row.attempts += 1
        db.commit()
        remaining = max(0, MAX_OTP_ATTEMPTS - otp_row.attempts)
        raise ValueError(f"Incorrect verification code ({remaining} attempt(s) remaining).")

    otp_row.consumed = True
    db.commit()

    token, session_row = _issue_session(db, email=email, provider=mode)
    return {
        "token": token,
        "user": {
            "email": session_row.email,
            "provider": session_row.provider,
            "session_expires_at": ensure_utc(session_row.expires_at).isoformat(),
        },
    }


def validate_session_token(db: Session, token: Optional[str]) -> Optional[Dict[str, str]]:
    """Decode JWT and verify active non-revoked session in SQLite."""
    if not token:
        return None
    cfg = get_settings()
    try:
        payload = jwt.decode(token, cfg.stellaris_jwt_secret, algorithms=["HS256"])
        jti = payload.get("jti")
        if not jti:
            return None
    except jwt.PyJWTError:
        return None

    row = db.query(AuthSession).filter(AuthSession.token_jti == jti, AuthSession.revoked.is_(False)).first()
    if not row:
        return None
    if datetime.now(timezone.utc) > ensure_utc(row.expires_at):
        row.revoked = True
        db.commit()
        return None

    return {
        "email": row.email,
        "provider": row.provider,
        "session_expires_at": ensure_utc(row.expires_at).isoformat(),
    }


def revoke_session_token(db: Session, token: Optional[str]) -> None:
    if not token:
        return
    cfg = get_settings()
    try:
        payload = jwt.decode(token, cfg.stellaris_jwt_secret, algorithms=["HS256"])
        jti = payload.get("jti")
    except jwt.PyJWTError:
        return
    if not jti:
        return
    row = db.query(AuthSession).filter(AuthSession.token_jti == jti).first()
    if row:
        row.revoked = True
        db.commit()
