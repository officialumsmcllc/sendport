import os
import unittest
from types import SimpleNamespace
from unittest.mock import AsyncMock, patch
from email import policy
from email.parser import BytesParser

os.environ["MTA_SECRET_KEY"] = "test" * 12
from server import mta_daemon as mta


class DeliveryTests(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        self.payload = mta.SendEmailPayload(
            from_address="sender@example.org",
            to_addresses=["recipient@other.example"],
            subject="Attachment test",
            message_id="msg_test",
            text="Hello",
            html="<p>Hello</p>",
            attachments=[mta.AttachmentItem(filename="report.txt", content="YWJj", contentType="text/plain")],
        )
        self.smtp = AsyncMock()
        self.smtp.sendmail.return_value = ({}, "OK")
        self.mx = AsyncMock(return_value="mx.other.example")
        for p in [patch.object(mta, "RELAY_HOST", None), patch.object(mta, "resolve_best_mx", self.mx),
                  patch.object(mta.aiosmtplib, "SMTP", return_value=self.smtp), patch.object(mta.os.path, "exists", return_value=False)]:
            p.start()
            self.addCleanup(p.stop)

    async def test_mime_and_envelope(self):
        result = await mta.deliver_email_direct(self.payload)
        self.assertEqual(result["recipient_count"], 1)
        self.mx.assert_awaited_once_with("other.example")
        _, recipients, raw = self.smtp.sendmail.await_args.args
        self.assertEqual(recipients, self.payload.to_addresses)
        msg = BytesParser(policy=policy.default).parsebytes(raw)
        self.assertEqual(msg["Message-ID"], "<msg_test@example.org>")
        self.assertEqual(msg.get_content_type(), "multipart/mixed")
        self.assertEqual(msg.get_body().get_content_type(), "text/html")
        attachment, = msg.iter_attachments()
        self.assertEqual(attachment.get_filename(), "report.txt")
        self.assertEqual(attachment.get_payload(decode=True), b"abc")

    async def test_reject_mixed_envelope(self):
        self.payload.to_addresses.append("test@else.example")
        with self.assertRaises(mta.HTTPException) as err:
            await mta.deliver_email_direct(self.payload)
        self.assertEqual(err.exception.status_code, 400)
        self.smtp.sendmail.assert_not_awaited()

    async def test_invalid_attachment_aborts(self):
        self.payload.attachments[0].content = "!!!"
        with self.assertRaises(mta.HTTPException) as err:
            await mta.deliver_email_direct(self.payload)
        self.assertEqual(err.exception.status_code, 422)
        self.smtp.sendmail.assert_not_awaited()

    async def test_refusal_is_not_success(self):
        self.smtp.sendmail.return_value = ({"recipient@other.example": SimpleNamespace(code=450)}, "")
        with self.assertRaises(mta.HTTPException) as err:
            await mta.deliver_email_direct(self.payload)
        self.assertEqual(err.exception.status_code, 429)
