import test from "node:test";
import assert from "node:assert/strict";
import { effectiveWorkspace, newOverage } from "../lib/payments/entitlements";
import { mtaConfig } from "../lib/email/mta";
import { validateAttachments } from "../lib/email/dispatcher";
import { GET as cron } from "../app/api/cron/subscriptions/route";
import { NextRequest } from "next/server";
import { generateCryptomusSignature, verifyCryptomusWebhookSignature } from "../lib/payments/cryptomus";

test("quota charges only incremental overage", () => {
  assert.equal(newOverage(98, 5, 100), 3);
  assert.equal(newOverage(101, 1, 100), 1);
  assert.equal(newOverage(102, 1, 100), 1);
});

test("UTC rollover, expiry without a scheduler and lifetime accounts", () => {
  const now = new Date("2026-10-20T00:00:00Z");
  const ws = { plan: "GROWTH", dailyQuota: 3000, usedToday: 299, quotaResetAt: new Date(+now - 1), planExpiresAt: now };
  assert.equal(effectiveWorkspace(ws, now).dailyQuota, 100);
  assert.equal(effectiveWorkspace(ws, now).usedToday, 0);
  assert.equal(effectiveWorkspace({ ...ws, planExpiresAt: null }, now).dailyQuota, 3000);
  assert.equal(effectiveWorkspace({ ...ws, quotaResetAt: now }, now).usedToday, 299);
});

test("MTA rejects insecure URLs and missing keys", () => {
  process.env.MTA_SERVER_URL = "http://mail.invalid";
  process.env.MTA_SECRET_KEY = "x".repeat(40);
  assert.throws(mtaConfig);
  process.env.MTA_SERVER_URL = "https://mail.invalid";
  assert.equal(mtaConfig().mtaServerUrl, "https://mail.invalid");
  delete process.env.MTA_SECRET_KEY;
  assert.throws(mtaConfig);
});

test("invalid attachments fail before dispatch", () => {
  assert.throws(() => validateAttachments([{ filename: "file.txt", content: "bad!" }]));
  assert.throws(() => validateAttachments([{ filename: "x\r\ny", content: "YQ==" }]));
  validateAttachments([{ filename: "a.txt", content: "YQ==", contentType: "text/plain" }]);
});

test("unsigned scheduled calls are refused", async () => {
  delete process.env.CRON_SECRET;
  const req = new NextRequest("https://example.org/api/cron/subscriptions");
  assert.equal((await cron(req)).status, 401);
  process.env.CRON_SECRET = "fixture";
  assert.equal((await cron(req)).status, 401);
});

test("provider confirmation requires credentials and a matching signature", () => {
  const body = { amount: "20", currency: "USD" };
  const payload = JSON.stringify({ ...body, sign: generateCryptomusSignature(body, "fixture") });
  assert.equal(verifyCryptomusWebhookSignature(payload, "", "fixture"), true);
  assert.equal(verifyCryptomusWebhookSignature(payload, "", ""), false);
  assert.equal(verifyCryptomusWebhookSignature(payload, "", "different"), false);
});
