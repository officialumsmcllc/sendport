import assert from "node:assert/strict";
import test from "node:test";
import { senderSpf, matchesDkim } from "../lib/dns/verifier";
import { sendWelcomeEmail, sendEmailVerificationEmail } from "../lib/email/system-mailer";

test("SPF keeps the existing provider and policy", () => {
  for (const policy of ["-all", "~all"]) {
    const record = senderSpf(["v=spf1 include:spf.titan.email " + policy]);
    assert.equal(record.suggestion, "v=spf1 include:mail.getsendport.com include:spf.titan.email " + policy);
    assert.equal(senderSpf([record.suggestion]).authorized, true);
  }
  assert.equal(senderSpf(["v=spf1 include:getsendport.com.invalid ~all"]).authorized,false);
  assert.equal(senderSpf(["v=spf1 -all ip4:165.140.241.63"]).authorized,false);
  assert.equal(senderSpf(["v=spf1 -all","v=spf1 ~all"]).suggestion,"");
});

test("DKIM requires one exact public key", () => {
  const key = "A".repeat(80);
  const record = "v=DKIM1; k=rsa; p=" + key;
  assert.ok(matchesDkim([record],key));
  assert.ok(!matchesDkim([record+"X"], key));
  assert.ok(!matchesDkim([record,record],key));
  assert.ok(!matchesDkim([record],""));
});

test("signup mail opens code entry and welcome opens domains", async t => {
  const old = process.env.MTA_SECRET_KEY;
  process.env.MTA_SECRET_KEY = "x".repeat(40);
  t.after(()=>{if(old===undefined) delete process.env.MTA_SECRET_KEY; else process.env.MTA_SECRET_KEY=old});
  const messages: {subject:string;html:string;text:string}[]=[];
  t.mock.method(globalThis,"fetch",async (_url:string,opts:RequestInit)=>{
    messages.push(JSON.parse(String(opts.body)));
    return new Response("{}", {status:200});
  });
  const user={email:"customer+test@example.org"};
  await sendEmailVerificationEmail(user,"012345");
  await sendWelcomeEmail(user);
  assert.equal(messages.length,2);
  assert.ok(!messages[0].subject.includes("012345"));
  assert.ok(messages[0].html.includes("signup?verify=customer%2Btest%40example.org"));
  assert.ok(messages[0].text.includes("012345"));
  assert.ok(messages[1].html.includes("/dashboard/domains"));
  assert.ok(messages.every(m=>!m.html.includes("display:flex")));
});
