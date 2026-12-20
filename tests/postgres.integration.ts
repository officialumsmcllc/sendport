import { POST as single } from "../app/api/v1/emails/send/route";
import { POST as batch } from "../app/api/v1/emails/batch/route";
import { GET as me } from "../app/api/auth/me/route";
import { test } from "node:test";
import assert from "node:assert/strict";
import { NextRequest } from "next/server";
import { prisma } from "../lib/db/prisma";
import { enqueue, runDelivery, sendEmailEngine } from "../lib/email/dispatcher";
import { activatePaymentOrder } from "../lib/payments/activation";
import { processExpirations } from "../lib/payments/expiry";
import { GET, POST } from "../app/api/unsubscribe/[token]/route";
import { POST as webhook } from "../app/api/payments/cryptomus/webhook/route";
import { generateCryptomusSignature } from "../lib/payments/cryptomus";

test("disposable PostgreSQL billing, dispatch and worker integration", async t => {
  const url = new URL(process.env.DATABASE_URL || "about:blank");
  assert.equal(url.hostname, "127.0.0.1");
  assert.equal(url.port, "55487");
  assert.equal(process.env.SENDPORT_TEST_DATABASE, "disposable");
  const id = crypto.randomUUID();
  const user = await prisma.user.create({ data: { email: id + "@example.org" } });
  t.after(async () => {
    await prisma.workspace.deleteMany({ where: { slug: id } });
    await prisma.user.delete({ where: { id: user.id } });
    await prisma.$disconnect();
  });
  const ws = await prisma.workspace.create({ data: {
    name: "Test", slug: id, dailyQuota: 1, credits: 3, members: { create: { userId: user.id } },
    domains: { create: { userId: user.id, name: "example.org", status: "VERIFIED", dkimPublicKey: "", dkimPrivateKey: "" } },
  } });
  const workspaceId = ws.id;
  const balance = () => prisma.workspace.findUniqueOrThrow({ where: { id: workspaceId } });
  process.env.MTA_SERVER_URL = "https://mock.invalid";
  process.env.MTA_SECRET_KEY = crypto.randomUUID();
  let status = 200;
  const calls: any[] = [];
  global.fetch = async (target, init) => {
    assert.equal(target, "https://mock.invalid/v1/deliver");
    calls.push(JSON.parse(String(init?.body)));
    return Response.json({ status: "delivered", recipient_count: 1 }, { status });
  };
  const send = { workspaceId, from: "sender@example.org", to: "a@example.org", subject: "Hello", html: "<p>test</p>",
    attachments: [{ filename: "a.txt", content: "YWJj", contentType: "text/plain" }] };

  await t.test("concurrent sends reserve each recipient once and preserve attachments", async () => {
    const results = await Promise.allSettled(Array.from({length: 5}, () => sendEmailEngine(send)));
    assert.equal(results.filter(r => r.status === "fulfilled").length, 4);
    assert.equal((await balance()).credits, 0);
    assert.equal((await balance()).usedToday, 4);
    assert.equal(calls.length, 4);
    assert.deepEqual(calls[0].attachments, send.attachments);
  });

  const purchase = { userId: user.id, workspaceId, plan: "STARTER", method: "BANK_TRANSFER", isCreditTopup: true, creditsPurchased: 10000, amount: 5 };
  await t.test("concurrent approvals grant once and failed fulfillment rolls back", async () => {
    const order = await prisma.paymentTransaction.create({ data: purchase });
    const approvals = await Promise.all([activatePaymentOrder(order.id, "test"), activatePaymentOrder(order.id, "test")]);
    assert.ok(approvals.every(a => a.success));
    assert.equal((await balance()).credits, 10000);
    const broken = await prisma.paymentTransaction.create({ data: { ...purchase, workspaceId: "missing" } });
    assert.equal((await activatePaymentOrder(broken.id, "test")).success, false);
    assert.equal((await prisma.paymentTransaction.findUniqueOrThrow({ where: { id: broken.id } })).status, "PENDING");
    await prisma.paymentTransaction.update({ where: { id: broken.id }, data: { workspaceId } });
    assert.ok((await activatePaymentOrder(broken.id, "retry")).success);
    assert.equal((await balance()).credits, 20000);
  });

  await t.test("verified invoice amount, replay, and late cancellation", async () => {
    const uuid = crypto.randomUUID();
    const order = await prisma.paymentTransaction.create({ data: { ...purchase, referenceId: uuid, method: "CRYPTOMUS" } });
    const confirm = (amount: string, state = "paid") => {
      const data = { amount, status: state, order_id: order.id, currency: "USD", uuid, is_final: true };
      return webhook(new NextRequest("https://example.org", { method: "POST", body: JSON.stringify({
        ...data, sign: generateCryptomusSignature(data, "fixture"),
      }) }));
    };
    delete process.env.CRYPTOMUS_API_KEY;
    assert.equal((await confirm("5")).status, 503);
    process.env.CRYPTOMUS_API_KEY = "fixture";
    process.env.CRYPTOMUS_MERCHANT_ID = "fixture";
    assert.equal((await confirm("1")).status, 409);
    assert.equal((await confirm("5")).status, 200);
    assert.equal((await confirm("5")).status, 200);
    await confirm("5", "cancel");
    assert.equal((await balance()).credits, 30000);
    assert.equal((await prisma.paymentTransaction.findUniqueOrThrow({ where: { id: order.id } })).status, "APPROVED");
  });

  await t.test("deferred mail can be reclaimed once without charging again", async () => {
    status = 429;
    const result = await sendEmailEngine(send);
    assert.equal(result.status, "queued");
    const used = (await balance()).usedToday;
    await prisma.emailLog.update({ where: { messageId: result.id }, data: { nextAttemptAt: new Date(0) } });
    status = 200;
    const outcomes = await Promise.all([runDelivery(), runDelivery()]);
    assert.equal(outcomes.filter(r => r?.status === "delivered").length, 1);
    assert.equal((await balance()).usedToday, used);
    assert.equal(calls.at(-1).message_id, result.id);
    status = 502;
    assert.equal((await sendEmailEngine(send)).status, "failed");
    status = 200;
  });

  await t.test("distinct per-recipient unsubscribe, queued suppression and campaign replay", async () => {
    const audience = await prisma.audience.create({ data: { workspaceId, name: "Subscribers",
      contacts: { create: [{ email: send.to }, { email: "b@other.example" }] } } });
    const campaign = { audienceId: audience.id, fromEmail: send.from, requestKey: crypto.randomUUID() };
    const queued = await enqueue(send, campaign);
    assert.equal(queued.jobs.length, 2);
    assert.notEqual(queued.jobs[0].unsubscribeToken, queued.jobs[1].unsubscribeToken);
    assert.equal((await enqueue(send, campaign)).jobs.length, 0);
    const token = queued.jobs.find(j => j.to === send.to)!.unsubscribeToken;
    assert.equal((await GET()).status, 200);
    assert.equal(await prisma.suppression.count({ where: { workspaceId } }), 0);
    for (let i = 0; i < 2; i++) {
      const req = new NextRequest("https://example.org", { method: "POST", body: new URLSearchParams({"List-Unsubscribe":"One-Click"}) });
      assert.equal((await POST(req, { params: Promise.resolve({ token }) })).status, 200);
    }
    await assert.rejects(sendEmailEngine(send), /suppressed/);
    const before = calls.length;
    await runDelivery();
    await runDelivery();
    assert.equal(calls.length, before + 1);
    assert.deepEqual(calls.at(-1).to_addresses, ["b@other.example"]);
    const blast = await prisma.broadcastBlast.findUniqueOrThrow({ where: { id: queued.blast!.id } });
    assert.equal(blast.sentCount, 1);
    assert.equal(blast.failedCount, 1);
    assert.equal(blast.status, "PARTIAL");
  });

  await t.test("real HTTP handlers count one send, report errors and preserve suppression", async () => {
    const token = "sk_live_" + crypto.randomUUID();
    await prisma.apiKey.create({ data: { keyHash: token, keyPrefix: "test", name: "integration", workspaceId, userId: user.id } });
    const post = (data: unknown) => new NextRequest("https://example.org", {
      method: "POST", headers: { Authorization: "Bearer " + token }, body: JSON.stringify(data),
    });
    const request = { ...send, to: "fixture@gmail.com" };
    const used = (await balance()).usedToday;
    const result = await single(post(request));
    assert.equal(result.status, 200);
    assert.equal((await balance()).usedToday, used + 1);
    const profile = await me(post({}));
    assert.equal(profile.status, 200);
    assert.equal((await balance()).usedToday, used + 1);
    status = 502;
    assert.equal((await single(post(request))).status, 502);
    status = 200;
    const before = calls.length;
    const batchResult = await batch(post([send]));
    assert.equal((await batchResult.json()).data[0].status, "failed");
    assert.equal(calls.length, before);
    const multi = await sendEmailEngine({ ...send, to: ["one@example.org", "two@another.example"] });
    assert.equal(multi.status, "queued");
    assert.equal(multi.ids.length, 2);
    await prisma.emailLog.update({ where: { messageId: multi.ids[0] }, data: {
      status: "SENDING", attempts: 1, leaseId: "interrupted", nextAttemptAt: new Date(0),
    } });
    await runDelivery();
    await runDelivery();
    assert.deepEqual(calls.slice(-2).flatMap(c => c.to_addresses).sort(), ["one@example.org", "two@another.example"]);
  });

  await t.test("expiry notices are deduplicated and early renewal preserves paid time", async () => {
    const now = new Date();
    await prisma.workspace.update({ where: { id: workspaceId }, data: { plan: "GROWTH", planExpiresAt: now } });
    const results = await Promise.all([processExpirations(now), processExpirations(now)]);
    assert.equal(results[0].sent + results[1].sent, 1);
    const next = new Date(+now + 86400000);
    await prisma.workspace.update({ where: { id: workspaceId }, data: { planExpiresAt: next, isPlanExpired: false } });
    const order = await prisma.paymentTransaction.create({ data: { ...purchase, plan: "GROWTH", isCreditTopup: false, creditsPurchased: null } });
    assert.ok((await activatePaymentOrder(order.id, "test")).success);
    assert.equal(+(await balance()).planExpiresAt!, +next + 30 * 86400000);
  });
});
