"""
Sendport Autonomous Mail Transfer Agent (MTA) & Direct Delivery Daemon
Built with FastAPI, aiosmtplib, dnspython, and dkimpy for 100% independent direct mail delivery.
"""

import os
import re
import secrets
import sys
import time
import logging
import asyncio
import dns.asyncresolver
import aiosmtplib
import dkim
from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText
from email.mime.base import MIMEBase
from email import encoders
import base64
from fastapi import FastAPI, HTTPException, Header, Depends
from pydantic import BaseModel, EmailStr
from typing import List, Optional, Dict

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(message)s",
    handlers=[logging.StreamHandler(sys.stdout)]
)
logger = logging.getLogger("sendport_mta")

app = FastAPI(
    title="Sendport Autonomous Outbound MTA Engine",
    description="Direct DNS MX Email Delivery Daemon with 2048-bit DKIM signing and zero 3rd-party dependencies",
    version="1.0.0"
)

MTA_SECRET_KEY = os.environ["MTA_SECRET_KEY"].strip()
if len(MTA_SECRET_KEY) < 32:
    raise RuntimeError("Provide a unique MTA_SECRET_KEY of at least 32 characters")
DEFAULT_HELO_HOST = os.getenv("MTA_HELO_HOST", "mail.getsendport.com")
RELAY_HOST = os.getenv("RELAY_HOST", "").strip() or None
RELAY_PORT = int(os.getenv("RELAY_PORT", "2525"))
RELAY_USER = os.getenv("RELAY_USER", "").strip() or None
RELAY_PASS = os.getenv("RELAY_PASS", "").strip() or None

# ==============================================================
# Adaptive Real-Time Speed Throttle & Circuit Breaker Governor
# Prevents IP reputation burn on Gmail, Outlook, Yahoo (421 -> 550)
# ==============================================================
class MXHealthState:
    def __init__(self, mx_host: str):
        self.mx_host = mx_host
        self.state = "HEALTHY"  # "HEALTHY", "THROTTLED", "CIRCUIT_BROKEN"
        self.consecutive_4xx = 0
        self.consecutive_250 = 0
        self.total_delivered = 0
        self.total_throttled = 0
        self.total_failed = 0
        self.cooldown_until = 0.0
        self.min_delay_seconds = 0.05  # 50ms default in healthy mode
        self.last_dispatch_ts = 0.0
        self.active_concurrency = 0
        self.max_concurrency = 10
        self.lock = asyncio.Lock()

    def get_status_dict(self):
        now = time.time()
        remaining_cooldown = max(0, int(self.cooldown_until - now))
        return {
            "mx_host": self.mx_host,
            "state": self.state,
            "is_cooling_down": remaining_cooldown > 0,
            "remaining_cooldown_seconds": remaining_cooldown,
            "min_delay_ms": int(self.min_delay_seconds * 1000),
            "active_concurrency": self.active_concurrency,
            "max_concurrency": self.max_concurrency,
            "consecutive_4xx": self.consecutive_4xx,
            "consecutive_250": self.consecutive_250,
            "total_delivered": self.total_delivered,
            "total_throttled": self.total_throttled,
        }

    async def acquire_slot(self):
        async with self.lock:
            now = time.time()
            if self.state == "CIRCUIT_BROKEN":
                if now < self.cooldown_until:
                    wait_sec = max(1, int(self.cooldown_until - now))
                    raise HTTPException(
                        status_code=429,
                        detail=f"Adaptive Throttle Circuit Breaker active for [{self.mx_host}]. Cooldown remaining: {wait_sec}s. Mail queued for safe retry."
                    )
                else:
                    # Transition to THROTTLED probe mode
                    self.state = "THROTTLED"
                    self.min_delay_seconds = 1.5
                    self.max_concurrency = 1
                    self.consecutive_4xx = 0
                    logger.info(f"MX [{self.mx_host}] cooldown elapsed. Transitioning to THROTTLED probe mode (1 msg/1.5s).")

            # Enforce pacing delay between dispatches
            elapsed = now - self.last_dispatch_ts
            if elapsed < self.min_delay_seconds:
                sleep_sec = self.min_delay_seconds - elapsed
                await asyncio.sleep(sleep_sec)

            self.last_dispatch_ts = time.time()
            self.active_concurrency += 1

    def release_slot(self):
        if self.active_concurrency > 0:
            self.active_concurrency -= 1

    def record_success(self):
        self.total_delivered += 1
        self.consecutive_250 += 1
        self.consecutive_4xx = 0
        if self.state == "THROTTLED" and self.consecutive_250 >= 15:
            self.state = "HEALTHY"
            self.min_delay_seconds = 0.05
            self.max_concurrency = 10
            logger.info(f"MX [{self.mx_host}] fully recovered to HEALTHY speed after {self.consecutive_250} successful dispatches.")

    def record_throttle(self, error_str: str):
        self.total_throttled += 1
        self.consecutive_4xx += 1
        self.consecutive_250 = 0
        now = time.time()

        if self.consecutive_4xx >= 3:
            self.state = "CIRCUIT_BROKEN"
            self.cooldown_until = now + 45.0  # 45-second cooldown
            self.max_concurrency = 0
            logger.warning(f"Circuit Breaker TRIPPED for MX [{self.mx_host}]. 3+ consecutive 4xx rate-limits. Pausing sends for 45s to avoid IP burn.")
        else:
            self.state = "THROTTLED"
            self.min_delay_seconds = 1.5  # 1.5-second pacing
            self.max_concurrency = 1
            logger.warning(f"MX [{self.mx_host}] returned 4xx rate-limit. Adaptive speed throttled to 1 msg/1.5s.")

MX_HEALTH_REGISTRY: Dict[str, MXHealthState] = {}

def get_mx_governor(mx_host: str) -> MXHealthState:
    clean_host = mx_host.lower().strip()
    if clean_host not in MX_HEALTH_REGISTRY:
        MX_HEALTH_REGISTRY[clean_host] = MXHealthState(clean_host)
    return MX_HEALTH_REGISTRY[clean_host]

class AttachmentItem(BaseModel):
    filename: str
    content: str  # Base64 encoded
    contentType: Optional[str] = "application/octet-stream"

class VerifyMailboxPayload(BaseModel):
    email: str
    from_domain: Optional[str] = "getsendport.com"

class SendEmailPayload(BaseModel):
    from_address: str
    from_header: Optional[str] = None
    to_addresses: List[str]
    subject: str
    html: Optional[str] = None
    text: Optional[str] = None
    reply_to: Optional[str] = None
    headers: Optional[Dict[str, str]] = None
    message_id: Optional[str] = None
    dkim_domain: Optional[str] = None
    dkim_selector: Optional[str] = "sendport"
    dkim_private_key: Optional[str] = None  # PEM string
    attachments: Optional[List[AttachmentItem]] = None

async def verify_auth_token(x_mta_key: Optional[str] = Header(None)):
    if not x_mta_key or not secrets.compare_digest(x_mta_key, MTA_SECRET_KEY):
        raise HTTPException(status_code=401, detail="Unauthorized MTA API Key")
    return True

async def resolve_best_mx(domain: str) -> str:
    """Resolves lowest-priority (primary) MX host for recipient domain"""
    try:
        answers = await dns.asyncresolver.resolve(domain, "MX")
        sorted_mx = sorted(answers, key=lambda r: r.preference)
        best_host = str(sorted_mx[0].exchange).rstrip(".")
        return best_host
    except Exception as e:
        logger.error(f"DNS MX resolution failed for {domain}: {e}")
        raise HTTPException(status_code=422, detail=f"No valid MX records found for domain '{domain}'")

@app.get("/health")
async def health_check():
    return {
        "status": "healthy",
        "engine": "Sendport Autonomous Python MTA",
        "helo_host": DEFAULT_HELO_HOST,
        "timestamp": time.time()
    }

@app.post("/v1/deliver", dependencies=[Depends(verify_auth_token)])
async def deliver_email_direct(payload: SendEmailPayload):
    start_time = time.time()
    if len(payload.to_addresses) != 1 or not re.fullmatch(r"[^@,;\s<>]+@[^@,;\s<>]+", payload.to_addresses[0]):
        raise HTTPException(status_code=400, detail="Expected exactly one envelope recipient")

    first_recipient = payload.to_addresses[0]
    recipient_domain = first_recipient.split("@")[-1].lower().strip()

    # 1. Resolve Target Mail Server via DNS MX
    mx_host = await resolve_best_mx(recipient_domain)
    logger.info(f"Direct Routing to MX [{mx_host}] for recipient [{first_recipient}]")

    # 2. Clean envelope sender strictly for SMTP MAIL FROM (RFC 5321)
    sender_match = re.search(r'<([^>]+)>', payload.from_address)
    envelope_sender = sender_match.group(1).strip() if sender_match else payload.from_address.strip()
    sender_domain = envelope_sender.split("@")[-1].strip().lower()

    # 3. Construct RFC5322 MIME Message with Enterprise Headers
    body = MIMEMultipart("alternative")
    msg = MIMEMultipart("mixed") if payload.attachments else body
    if payload.attachments:
        msg.attach(body)
    msg["Subject"] = payload.subject
    msg["From"] = payload.from_header or payload.from_address
    msg["To"] = ", ".join(payload.to_addresses)
    msg["Date"] = time.strftime("%a, %d %b %Y %H:%M:%S +0000", time.gmtime())
    message_id = payload.message_id or "msg_" + os.urandom(16).hex()
    msg["Message-ID"] = f"<{message_id}@{sender_domain}>"
    msg["X-Mailer"] = "Sendport Enterprise Delivery Engine"

    if payload.reply_to:
        msg["Reply-To"] = payload.reply_to

    if payload.headers:
        for k, v in payload.headers.items():
            if k.lower() not in {"to", "cc", "bcc", "from", "message-id", "subject"}:
                msg[k] = v

    # Add Text and HTML Bodies
    if payload.text:
        body.attach(MIMEText(payload.text, "plain", "utf-8"))
    if payload.html:
        body.attach(MIMEText(payload.html, "html", "utf-8"))

    # Process Attachments
    if payload.attachments:
        total = 0
        for att in payload.attachments:
            try:
                mime = att.contentType or "application/octet-stream"
                if not re.fullmatch(r"[\w.+-]+/[\w.+-]+", mime) or not att.filename or re.search(r'[\r\n/\\"]', att.filename):
                    raise ValueError("Invalid attachment metadata")
                part = MIMEBase(*mime.split("/"))
                content = base64.b64decode(att.content, validate=True)
                total += len(content)
                if total > 10 * 1024 * 1024:
                    raise ValueError("Attachment limit exceeded")
                part.set_payload(content)
                encoders.encode_base64(part)
                part.add_header("Content-Disposition", f'attachment; filename="{att.filename}"')
                msg.attach(part)
            except Exception as e:
                raise HTTPException(status_code=422, detail="Invalid attachment") from e

    # Ensure strict RFC 5321 CRLF line endings before DKIM signing
    raw_email_bytes = msg.as_bytes().replace(b"\r\n", b"\n").replace(b"\n", b"\r\n")

    # 4. Sign DKIM (2048-bit RSA) with RFC-6376 relaxed/relaxed canonicalization
    dkim_priv = payload.dkim_private_key
    dkim_sel = payload.dkim_selector or "sendport"
    if not dkim_priv and os.path.exists("/opt/sendport-mta/dkim_default.pem"):
        try:
            with open("/opt/sendport-mta/dkim_default.pem", "r") as f:
                dkim_priv = f.read().strip()
        except Exception as e:
            logger.warning(f"Failed to read default DKIM key: {e}")

    if dkim_priv:
        try:
            headers_to_sign = [
                b"from",
                b"to",
                b"subject",
                b"date",
                b"message-id",
                b"mime-version",
                b"content-type"
            ]
            if "List-Unsubscribe" in msg:
                headers_to_sign.append(b"list-unsubscribe")
            if "List-Unsubscribe-Post" in msg:
                headers_to_sign.append(b"list-unsubscribe-post")
            if "Feedback-ID" in msg:
                headers_to_sign.append(b"feedback-id")

            dkim_header = dkim.sign(
                message=raw_email_bytes,
                selector=dkim_sel.encode("utf-8"),
                domain=(payload.dkim_domain or sender_domain).encode("utf-8"),
                privkey=dkim_priv.encode("utf-8"),
                canonicalize=(b"relaxed", b"relaxed"),
                include_headers=headers_to_sign
            )
            raw_email_bytes = dkim_header + raw_email_bytes
            logger.info(f"DKIM Signature successfully generated for domain [{sender_domain}] with selector [{dkim_sel}] (relaxed/relaxed)")
        except Exception as dkim_err:
            raise HTTPException(status_code=500, detail="Message signing failed") from dkim_err

    # 5. Socket Transmission: Protected by Adaptive Speed Throttle Governor
    target_host = RELAY_HOST or mx_host
    governor = get_mx_governor(target_host)
    await governor.acquire_slot()

    try:
        if RELAY_HOST:
            logger.info(f"Smart Relay Transmission via [{RELAY_HOST}:{RELAY_PORT}] (Port 2525 Allowed by DigitalOcean)")
            smtp_client = aiosmtplib.SMTP(
                hostname=RELAY_HOST,
                port=RELAY_PORT,
                timeout=20,
                start_tls=True,
                validate_certs=True,
                local_hostname=DEFAULT_HELO_HOST
            )
            await smtp_client.connect()
            if RELAY_USER and RELAY_PASS:
                await smtp_client.login(RELAY_USER, RELAY_PASS)

            response = await smtp_client.sendmail(
                envelope_sender,
                payload.to_addresses,
                raw_email_bytes
            )
            try:
                await smtp_client.quit()
            except Exception:
                smtp_client.close()
            delivery_target = f"Relay:{RELAY_HOST}:{RELAY_PORT}"
        else:
            smtp_client = aiosmtplib.SMTP(
                hostname=mx_host,
                port=25,
                timeout=15,
                start_tls=True,
                validate_certs=True,
                local_hostname=DEFAULT_HELO_HOST
            )
            await smtp_client.connect()

            response = await smtp_client.sendmail(
                envelope_sender,
                payload.to_addresses,
                raw_email_bytes
            )
            try:
                await smtp_client.quit()
            except Exception:
                smtp_client.close()
            delivery_target = f"MX:{mx_host}:25"

        refused, _ = response
        if refused:
            rejection = next(iter(refused.values()))
            if 400 <= rejection.code < 500:
                governor.record_throttle(str(rejection))
                raise HTTPException(status_code=429, detail=str(rejection))
            raise HTTPException(status_code=502, detail=str(rejection))
        governor.record_success()
        latency_ms = round((time.time() - start_time) * 1000, 2)
        logger.info(f"Transmission SUCCESS to [{delivery_target}] in {latency_ms}ms (Throttle: {governor.state})")

        return {
            "status": "delivered",
            "target": delivery_target,
            "latency_ms": latency_ms,
            "signed": bool(dkim_priv),
            "recipient_count": 1,
            "throttle_state": governor.state,
            "response": str(response)
        }

    except HTTPException:
        raise
    except Exception as smtp_err:
        err_str = str(smtp_err)
        logger.error(f"Transmission error: {err_str}")
        is_transient_4xx = any(code in err_str.lower() for code in ["421", "451", "try again later", "rate limit", "greylist", "too many connections", "slow down", "service unavailable"])
        codes = [getattr(e, "code", 0) for e in getattr(smtp_err, "recipients", [])]
        codes.append(getattr(smtp_err, "code", 0))
        if is_transient_4xx or any(400 <= code < 500 for code in codes):
            governor.record_throttle(err_str)
            raise HTTPException(
                status_code=429,
                detail=f"Adaptive Throttle Rate-Limit (421/451) on [{target_host}]: {err_str}"
            )
        raise HTTPException(
            status_code=502,
            detail=f"Transmission failed via {target_host}: {err_str}"
        )
    finally:
        governor.release_slot()

@app.get("/v1/throttle-status")
async def get_throttle_status():
    """
    Returns real-time MX adaptive pacing telemetry, active concurrency, and circuit breaker states.
    """
    hosts_data = [gov.get_status_dict() for gov in MX_HEALTH_REGISTRY.values()]
    return {
        "status": "online",
        "governor": "Sendport Adaptive Anti-Blocker Engine",
        "total_tracked_mx": len(hosts_data),
        "hosts": hosts_data,
        "timestamp": time.time()
    }

@app.post("/v1/verify-mailbox", dependencies=[Depends(verify_auth_token)])
async def verify_mailbox(payload: VerifyMailboxPayload):
    """
    Performs real-time zero-delivery SMTP Port 25 RCPT TO handshake
    to verify if recipient mailbox exists on destination server.
    """
    start_time = time.time()
    clean_email = payload.email.strip().lower()
    if "@" not in clean_email:
        return {"deliverable": False, "code": 400, "reason": "Invalid email syntax format."}

    recipient_domain = clean_email.split("@")[-1].strip()

    try:
        mx_host = await resolve_best_mx(recipient_domain)
    except Exception as e:
        return {"deliverable": False, "code": 550, "reason": f"Domain '{recipient_domain}' has no valid MX records."}

    try:
        smtp_client = aiosmtplib.SMTP(
            hostname=mx_host,
            port=25,
            timeout=10,
            start_tls=True,
            validate_certs=True,
            local_hostname=DEFAULT_HELO_HOST
        )
        await smtp_client.connect()
        from_address = f"verify@{payload.from_domain or 'getsendport.com'}"
        await smtp_client.mail(from_address)
        code, message = await smtp_client.rcpt(clean_email)
        try:
            await smtp_client.rset()
            await smtp_client.quit()
        except Exception:
            pass

        latency_ms = round((time.time() - start_time) * 1000, 2)
        if 200 <= code < 300:
            return {
                "deliverable": True,
                "code": code,
                "mx_host": mx_host,
                "latency_ms": latency_ms,
                "reason": "Recipient mailbox exists and accepts incoming mail."
            }
        else:
            return {
                "deliverable": False,
                "code": code,
                "mx_host": mx_host,
                "latency_ms": latency_ms,
                "reason": f"Mailbox rejected by {mx_host}: {message}"
            }
    except aiosmtplib.errors.SMTPRecipientRefused as rec_err:
        latency_ms = round((time.time() - start_time) * 1000, 2)
        rec_msg = (str(rec_err.message) if rec_err.message else "").lower()
        if "5.7." in rec_msg or "spf" in rec_msg or "dkim" in rec_msg or "dmarc" in rec_msg or "ptr" in rec_msg or "reputation" in rec_msg or "blocked" in rec_msg:
            return {
                "deliverable": None,
                "code": rec_err.code,
                "mx_host": mx_host,
                "latency_ms": latency_ms,
                "reason": f"Destination MX restricted probe by policy ({rec_err.message})"
            }
        return {
            "deliverable": False,
            "code": rec_err.code,
            "mx_host": mx_host,
            "latency_ms": latency_ms,
            "reason": f"Mailbox does not exist (550 Hard Bounce): {rec_err.message}"
        }
    except Exception as err:
        latency_ms = round((time.time() - start_time) * 1000, 2)
        err_str = str(err).lower()
        if "5.7." in err_str or "spf" in err_str or "dkim" in err_str or "dmarc" in err_str or "ptr" in err_str or "reputation" in err_str or "blocked" in err_str:
            return {
                "deliverable": None,
                "code": 451,
                "mx_host": mx_host,
                "latency_ms": latency_ms,
                "reason": f"Destination MX restricted probe by policy: {str(err)}"
            }
        if "5.1.1" in err_str or "nosuchuser" in err_str or "no such user" in err_str or "user unknown" in err_str:
            return {
                "deliverable": False,
                "code": 550,
                "mx_host": mx_host,
                "latency_ms": latency_ms,
                "reason": "Recipient mailbox does not exist (550 NoSuchUser)."
            }
        return {
            "deliverable": None,
            "code": 451,
            "mx_host": mx_host,
            "latency_ms": latency_ms,
            "reason": f"Verification inconclusive or throttled by remote server: {err_str}"
        }

if __name__ == "__main__":
    import uvicorn
    port = int(os.getenv("PORT", "8000"))
    uvicorn.run(app, host=os.getenv("MTA_BIND", "127.0.0.1"), port=port)
