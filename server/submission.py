"""Authenticated SMTP submission for Sendport transactional mail."""
import asyncio
import json
import logging
import os
import re
import ssl
from collections import deque
from email import policy
from email.parser import BytesParser
from time import monotonic
from urllib.request import Request, HTTPRedirectHandler, build_opener
from urllib.error import HTTPError
from aiosmtpd.smtp import SMTP, AuthResult

HOST = "mail.getsendport.com"
attempts = {}
slots = asyncio.Semaphore(12)


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None


def api(key, payload=None):
    route = "domains" if payload is None else "emails/send"
    req = Request("https://getsendport.com/api/v1/" + route,
                  data=None if payload is None else json.dumps(payload).encode(),
                  headers={"Authorization": "Bearer " + key, "Content-Type": "application/json"})
    with build_opener(NoRedirect()).open(req, timeout=35) as response:
        return json.load(response)


class Submission(SMTP):
    async def authenticate_key(self, result):
        if not isinstance(result, AuthResult) or not result.success:
            return result
        denied = AuthResult(success=False, handled=False)
        peer = self.session.peer[0]
        now = monotonic()
        if len(attempts) >= 4096:
            for ip in list(attempts):
                if not attempts[ip] or attempts[ip][-1] < now - 60:
                    del attempts[ip]
            if len(attempts) >= 4096 and peer not in attempts:
                return denied
        bucket = attempts.setdefault(peer, deque())
        while bucket and bucket[0] < now - 60:
            bucket.popleft()
        if len(bucket) >= 15:
            return denied
        bucket.append(now)
        login, password = result.auth_data
        if login != b"api" or not re.fullmatch(rb"sk_live_[a-zA-Z0-9_-]{24,128}", password):
            return denied
        try:
            async with slots:
                data = await asyncio.to_thread(api, password.decode())
            if not isinstance(data.get("domains"), list):
                return denied
            result.auth_data = (password.decode(), {
                d["name"].lower() for d in data["domains"] if d["status"] == "VERIFIED"
            })
            if now in bucket:
                bucket.remove(now)
            return result
        except HTTPError as exc:
            if exc.code in (401, 403):
                return denied
        except Exception:
            pass
        return AuthResult(success=False, handled=False, message="454 4.7.0 Authentication unavailable")

    async def auth_LOGIN(self, server, args):
        return await self.authenticate_key(await super().auth_LOGIN(server, args))

    async def auth_PLAIN(self, server, args):
        return await self.authenticate_key(await super().auth_PLAIN(server, args))


class Relay:
    async def handle_RCPT(self, server, session, envelope, address, options):
        if envelope.rcpt_tos:
            return "452 4.5.3 Submit one recipient per message"
        envelope.rcpt_tos.append(address)
        return "250 OK"

    async def handle_DATA(self, server, session, envelope):
        if not session.authenticated:
            return "530 Authentication required"
        key, domains = session.auth_data
        try:
            msg = BytesParser(policy=policy.default).parsebytes(envelope.original_content)
            if len(msg.get_all("From", [])) != 1 or len(msg["From"].addresses) != 1:
                return "550 Invalid From"
            sender = msg["From"].addresses[0]
            if sender.domain.lower() not in domains or sender.addr_spec.lower() != envelope.mail_from.lower():
                return "553 Use the same verified sender in From and MAIL FROM"
            if any(p.get_filename() or p.get_content_disposition() == "attachment" or
                   (not p.is_multipart() and p.get_content_type() not in ("text/plain", "text/html"))
                   for p in msg.walk()):
                return "554 Use the HTTPS API for attachments"
            payload = {"from": str(sender), "to": envelope.rcpt_tos, "subject": str(msg["Subject"] or ""),
                       "track_opens": False, "track_clicks": False}
            if msg["Reply-To"]:
                payload["reply_to"] = str(msg["Reply-To"])
            for kind in ("plain", "html"):
                part = msg.get_body((kind,))
                if part:
                    payload["text" if kind == "plain" else "html"] = part.get_content()
            if not payload["subject"] or not (payload.get("text") or payload.get("html")):
                return "554 Subject and message required"
        except Exception:
            return "554 Malformed message"
        try:
            async with slots:
                result = await asyncio.to_thread(api, key, payload)
            if result.get("status") in ("delivered", "queued"):
                return "250 2.0.0 Accepted"
            return "550 Delivery rejected"
        except HTTPError as exc:
            if exc.code in (400, 401, 403, 422):
                return "550 Check sender verification, quota and recipient"
        except Exception:
            pass
        return "451 Delivery service unavailable"


async def main():
    logging.getLogger("mail.log").setLevel(logging.CRITICAL)
    ctx = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
    ctx.minimum_version = ssl.TLSVersion.TLSv1_2
    path = os.environ["CREDENTIALS_DIRECTORY"]
    ctx.load_cert_chain(path + "/cert", path + "/key")
    loop = asyncio.get_running_loop()
    def factory(starttls):
        # Port 465 is already wrapped by create_server before SMTP starts.
        return Submission(Relay(), hostname=HOST, auth_required=True, auth_require_tls=starttls,
                          tls_context=ctx if starttls else None, require_starttls=starttls,
                          authenticator=lambda *args: AuthResult(success=True, auth_data=args[-1]),
                          data_size_limit=2097152, timeout=90, command_call_limit=100)
    async with await loop.create_server(lambda: factory(True), "0.0.0.0", 587), \
               await loop.create_server(lambda: factory(False), "0.0.0.0", 465, ssl=ctx):
        await asyncio.Event().wait()


if __name__ == "__main__":
    asyncio.run(main())
