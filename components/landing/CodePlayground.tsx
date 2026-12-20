"use client";

import React, { useState } from "react";
import { Copy, Check } from "lucide-react";

export type Language =
  | "node"
  | "next"
  | "python"
  | "go"
  | "rust"
  | "php"
  | "ruby"
  | "curl"
  | "smtp";

export type Framework =
  | "Next.js"
  | "Node.js"
  | "Express"
  | "Hono"
  | "Remix"
  | "Nuxt"
  | "Bun"
  | "Astro";

export function CodePlayground() {
  const [activeLang, setActiveLang] = useState<Language>("curl");

  const [copied, setCopied] = useState(false);



  const languages: { id: Language; label: string; icon: string }[] = [
    { id: "curl", label: "cURL", icon: ">_" },
    { id: "node", label: "Node.js", icon: "JS" },
    { id: "next", label: "Next.js", icon: "▲" },
    { id: "python", label: "Python", icon: "Py" },
    { id: "go", label: "Go", icon: "Go" },
    { id: "rust", label: "Rust", icon: "Rs" },
    { id: "php", label: "PHP", icon: "PHP" },
    { id: "ruby", label: "Ruby", icon: "Rb" },
    { id: "smtp", label: "SMTP", icon: "✉" },
  ];

  const getCodeSnippet = (): string => {
    switch (activeLang) {
      case "curl":
        return `curl -X POST https://getsendport.com/api/v1/emails/send \\
  -H "Authorization: Bearer \${SENDPORT_API_KEY:-sk_live_your_api_key_here}" \\
  -H "Content-Type: application/json" \\
  -d '{
    "from": "Acme <hello@yourdomain.com>",
    "to": ["recipient@example.com"],
    "subject": "Welcome to Acme",
    "html": "<h1>Thanks for signing up!</h1>",
    "track_opens": true,
    "track_clicks": true
  }'`;

      case "node":
        return `// Native fetch (Node.js 18+ / Zero dependencies)
const response = await fetch("https://getsendport.com/api/v1/emails/send", {
  method: "POST",
  headers: {
    "Authorization": \`Bearer \${process.env.SENDPORT_API_KEY || 'sk_live_your_api_key_here'}\`,
    "Content-Type": "application/json",
  },
  body: JSON.stringify({
    from: "Sendport <onboarding@yourdomain.com>",
    to: ["alex@example.com"],
    subject: "Your 2FA Security Code: 849-204",
    html: "<strong>Your verification code is 849-204</strong> (expires in 10 mins)",
    track_opens: true,
  }),
});

const data = await response.json();
console.log("Delivered successfully:", data.id);`;

      case "next":
        return `// app/api/send/route.ts (Next.js 15 App Router)
import { NextResponse } from 'next/server';

export async function POST() {
  try {
    const res = await fetch('https://getsendport.com/api/v1/emails/send', {
      method: 'POST',
      headers: {
        'Authorization': \`Bearer \${process.env.SENDPORT_API_KEY || 'sk_live_your_api_key_here'}\`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: 'Acme <hello@yourdomain.com>',
        to: ['client@example.com'],
        subject: 'Welcome to our platform 🚀',
        html: '<p>Welcome! Your account is ready.</p>',
        track_opens: true,
        track_clicks: true,
      }),
    });

    const data = await res.json();
    return NextResponse.json(data);
  } catch (error) {
    return NextResponse.json({ error: "Failed to dispatch email" }, { status: 500 });
  }
}`;

      case "python":
        return `import os
import requests

response = requests.post(
    "https://getsendport.com/api/v1/emails/send",
    headers={
        "Authorization": f"Bearer {os.environ.get('SENDPORT_API_KEY', 'sk_live_your_api_key_here')}",
        "Content-Type": "application/json",
    },
    json={
        "from": "Billing <invoices@yourdomain.com>",
        "to": ["finance@example.com"],
        "subject": "Invoice #1049 for Cloud Services",
        "html": "<h1>Invoice Paid</h1><p>Amount: $249.00 USD</p>",
        "track_opens": True,
    },
)

print("Dispatched:", response.json())`;

      case "go":
        return `package main

import (
	"bytes"
	"encoding/json"
	"fmt"
	"net/http"
	"os"
)

func main() {
	apiKey := os.Getenv("SENDPORT_API_KEY")
	if apiKey == "" {
		apiKey = "sk_live_your_api_key_here"
	}

	payload, _ := json.Marshal(map[string]interface{}{
		"from":    "Umar <support@yourdomain.com>",
		"to":      []string{"user@example.com"},
		"subject": "Account Password Reset",
		"html":    "<p>Click here to reset your password securely.</p>",
	})

	req, _ := http.NewRequest("POST", "https://getsendport.com/api/v1/emails/send", bytes.NewBuffer(payload))
	req.Header.Set("Authorization", "Bearer "+apiKey)
	req.Header.Set("Content-Type", "application/json")

	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		panic(err)
	}
	defer resp.Body.Close()
	fmt.Printf("Status: %s\\n", resp.Status)
}`;

      case "rust":
        return `// HTTP POST using standard reqwest
let client = reqwest::Client::new();
let res = client.post("https://getsendport.com/api/v1/emails/send")
    .bearer_auth(std::env::var("SENDPORT_API_KEY").unwrap_or("sk_live_your_api_key_here".into()))
    .json(&serde_json::json!({
        "from": "alerts@yourdomain.com",
        "to": ["devops@example.com"],
        "subject": "Production Alert: High Traffic",
        "html": "<strong>Cluster status: Healthy</strong>"
    }))
    .send()
    .await?;`;

      case "php":
        return `<?php
$apiKey = getenv('SENDPORT_API_KEY') ?: 'sk_live_your_api_key_here';

$ch = curl_init('https://getsendport.com/api/v1/emails/send');
curl_setopt_array($ch, [
    CURLOPT_POST => true,
    CURLOPT_RETURNTRANSFER => true,
    CURLOPT_HTTPHEADER => [
        'Authorization: Bearer ' . $apiKey,
        'Content-Type: application/json'
    ],
    CURLOPT_POSTFIELDS => json_encode([
        'from' => 'Acme <hello@yourdomain.com>',
        'to' => ['client@example.com'],
        'subject' => 'Order #9821 Confirmed',
        'html' => '<p>Thank you for your order! Your tracking number is SP-9842.</p>',
        'track_opens' => true
    ])
]);

$response = curl_exec($ch);
curl_close($ch);
echo "Response: " . $response;
?>`;

      case "ruby":
        return `require 'net/http'
require 'uri'
require 'json'

uri = URI.parse('https://getsendport.com/api/v1/emails/send')
req = Net::HTTP::Post.new(uri)
req['Authorization'] = "Bearer #{ENV['SENDPORT_API_KEY'] || 'sk_live_your_api_key_here'}"
req['Content-Type'] = 'application/json'
req.body = {
  from: 'Acme Team <team@yourdomain.com>',
  to: ['founder@example.com'],
  subject: 'Welcome to Sendport',
  html: '<p>Lightning-fast delivery with 2048-bit DKIM.</p>'
}.to_json

res = Net::HTTP.start(uri.hostname, uri.port, use_ssl: true) do |http|
  http.request(req)
end

puts res.body`;

      case "smtp":
        return `# Standard SMTP Relay Configuration (WordPress / Laravel / Shopify)
Host:     smtp.getsendport.com
Port:     587 (TLS / STARTTLS) or 465 (SSL)
Username: api
Password: sk_live_your_api_key_here
Auth:     PLAIN / LOGIN

# Example PHPMailer / Laravel .env:
MAIL_MAILER=smtp
MAIL_HOST=smtp.getsendport.com
MAIL_PORT=587
MAIL_USERNAME=api
MAIL_PASSWORD=sk_live_your_api_key_here
MAIL_ENCRYPTION=tls
MAIL_FROM_ADDRESS="hello@yourdomain.com"
MAIL_FROM_NAME="Sendport"`;
    }
  };

const [failed,setFailed] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(getCodeSnippet());
      setCopied(true);
      setFailed(false);
      setTimeout(()=>setCopied(false),1800);
    } catch { setFailed(true); }
  }

  return <section className="sp-quick">
    <div><h2>From code to inbox.</h2>
      <p>Choose your language, set your API key and replace the sender with an address on your verified domain.</p>
      <div className="sp-languages">
        {languages.map(lang=><button key={lang.id} aria-pressed={lang.id===activeLang} onClick={()=>{setActiveLang(lang.id);setCopied(false);setFailed(false)}}>{lang.label}</button>)}
      </div>
    </div>
    <div className="sp-terminal">
      <div><span>{activeLang==="smtp"?"SMTP configuration":"POST  /api/v1/emails/send"}</span>
        <button onClick={copy} aria-live="polite">{copied?<Check size={15}/>:<Copy size={15}/>}{copied?"Copied":"Copy"}</button>
      </div>
      {failed && <p role="alert">Select the example and copy it manually.</p>}
      <pre tabIndex={0}><code>{getCodeSnippet().split(/("[A-Za-z_]+"(?=:)|"[^"\n]*"|\btrue\b|\bfalse\b)/).map((t,i)=>
        <span key={i} className={i%2 ? (/^"[A-Za-z_]+"$/.test(t) ? "sp-key":"sp-string") : undefined}>{t}</span>)}</code></pre>
    </div>
  </section>;
}
