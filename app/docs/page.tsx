"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Navbar } from "@/components/layout/Navbar";
import { Footer } from "@/components/layout/Footer";
import {
  Terminal,
  Copy,
  Check,
  Key,
  Send,
  Sparkles,
  ArrowRight,
  BookOpen,
} from "lucide-react";

export default function DocsPage() {
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [activeLang, setActiveLang] = useState<"curl" | "node" | "python" | "go">("curl");

  const [query,setQuery] = useState("");
  const [copyFailed,setCopyFailed] = useState(false);
  async function copyCode(id: string, text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopyFailed(false);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 2000);
    } catch { setCopyFailed(true); }
  }

  const curlExample = `curl -X POST https://getsendport.com/api/v1/emails/send \\
  -H "Authorization: Bearer $SENDPORT_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{
    "from": "Acme <hello@yourdomain.com>",
    "to": ["alex@example.com"],
    "subject": "Welcome to Acme SaaS",
    "html": "<strong>Your account has been activated!</strong>",
    "track_opens": true,
    "track_clicks": true
  }'`;

  const nodeExample = `// Native fetch (Node.js 18+ / Zero dependencies)
const res = await fetch("https://getsendport.com/api/v1/emails/send", {
  method: "POST",
  headers: {
    "Authorization": \`Bearer \${process.env.SENDPORT_API_KEY || 'sk_live_your_api_key_here'}\`,
    "Content-Type": "application/json",
  },
  body: JSON.stringify({
    from: "Acme <hello@yourdomain.com>",
    to: ["alex@example.com"],
    subject: "Welcome to Acme SaaS",
    html: "<strong>Your account has been activated!</strong>",
    track_opens: true,
    track_clicks: true,
  }),
});

const data = await res.json();
console.log("Dispatched Message ID:", data.id);`;

  const pythonExample = `import os
import requests

response = requests.post(
    "https://getsendport.com/api/v1/emails/send",
    headers={
        "Authorization": f"Bearer {os.environ.get('SENDPORT_API_KEY', 'sk_live_your_api_key_here')}",
        "Content-Type": "application/json",
    },
    json={
        "from": "Acme <hello@yourdomain.com>",
        "to": ["alex@example.com"],
        "subject": "Welcome to Acme SaaS",
        "html": "<strong>Your account has been activated!</strong>",
    },
)

print("Response:", response.json())`;

  const goExample = `package main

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
		"from":    "Acme <hello@yourdomain.com>",
		"to":      []string{"alex@example.com"},
		"subject": "Welcome to Acme SaaS",
		"html":    "<strong>Your account has been activated!</strong>",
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

  const topics = [
    ["quickstart","Quickstart","send email node curl python go"],["base-url","Base URL","api version"],
    ["authentication","Authentication","bearer key"],["send-email","Send email","POST /emails/send"],
    ["domains-api","Verify domain","POST /domains/verify"],["audiences-api","Create audience","POST /audiences"],
    ["link-checker-api","Check links","POST /tools/link-checker"],["usage-api","Usage","GET /usage quota"],
  ];
  const results = topics.filter(row=>row.join(" ").toLowerCase().includes(query.toLowerCase().trim()));

  return (
    <div className="sp-public sp-inner sp-docs flex min-h-screen flex-col">
      <Navbar dark={true} />

      <main id="sp-main" className="flex-1">
        {/* Header */}
        <section className="border-b border-slate-800/80 bg-slate-950/40 py-16">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="flex items-center gap-2 text-xs font-semibold text-primary-400 mb-3">
              <BookOpen className="w-4 h-4" /> Developer Documentation & Reference
            </div>
            <h1 className="text-3xl sm:text-5xl font-extrabold text-white tracking-tight">
              Email API documentation
            </h1>
            <p className="mt-3 text-sm sm:text-base text-slate-400 max-w-2xl leading-relaxed">
              Send email, check your domain and manage audiences with the GetSendport REST API.
            </p>
          </div>
        </section>

        {/* Documentation Content */}
        <section className="py-12 mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
            <aside className="lg:col-span-3">
              <nav className="sp-doc-nav" aria-label="Documentation">
                <input type="search" aria-label="Search documentation" placeholder="Find a topic or endpoint" value={query} onChange={e=>setQuery(e.target.value)}/>
                {results.map(([id,label])=><a key={id} href={"#"+id}>{label}</a>)}
                {!results.length && <span role="status">No matching topics</span>}
              </nav>
            </aside>

            {/* Main Documentation Body */}
            <div className="lg:col-span-9 space-y-12">
              {/* Quickstart */}
              <div id="quickstart" className="space-y-4">
                <h2 className="text-2xl font-bold text-white flex items-center gap-2">
                  <Terminal className="w-5 h-5 text-primary-400" /> Send your first email
                </h2>
                <p className="text-xs sm:text-sm text-slate-400 leading-relaxed">
                  Verify your sending domain, set SENDPORT_API_KEY on your server and replace the sender and recipient in this example.
                </p>

                {/* Code tabs */}
                <div className="rounded-2xl border border-slate-800 bg-slate-950 overflow-hidden shadow-xl">
                  <div className="flex flex-wrap gap-y-2 items-center justify-between border-b border-slate-800 bg-slate-900/50 px-4 py-2">
                    <div className="flex items-center gap-2">
                      {(["curl", "node", "python", "go"] as const).map((lang) => (
                        <button
                          key={lang}
                          onClick={() => setActiveLang(lang)}
                          className={`px-2 py-2 rounded-lg text-xs font-semibold uppercase tracking-wider transition-all ${
                            activeLang === lang
                              ? "bg-white text-black shadow-sm"
                              : "text-slate-400 hover:text-white"
                          }`}
                        >
                          {lang}
                        </button>
                      ))}
                    </div>
                    <button
                      onClick={() => {
                        const code =
                          activeLang === "curl"
                            ? curlExample
                            : activeLang === "node"
                            ? nodeExample
                            : activeLang === "python"
                            ? pythonExample
                            : goExample;
                        copyCode(activeLang, code);
                      }}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 text-xs flex items-center gap-1 font-mono"
                    >
                      {copiedId === activeLang ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copiedId === activeLang ? "Copied" : "Copy"}</span>
                    </button>
                  </div>
                  {copyFailed && <p role="alert">Select the code below and copy it manually.</p>}
                  <pre className="p-5 text-xs sm:text-sm font-mono text-slate-200 overflow-x-auto leading-relaxed bg-[#06080e]">
                    <code>
                      {activeLang === "curl" && curlExample}
                      {activeLang === "node" && nodeExample}
                      {activeLang === "python" && pythonExample}
                      {activeLang === "go" && goExample}
                    </code>
                  </pre>
                </div>
              </div>

              {/* Authentication */}
              <div id="base-url" className="space-y-3">
                <h2>Base URL</h2><code>https://getsendport.com/api/v1</code>
                <p>Append the paths below to this URL. Use HTTPS and send JSON bodies with Content-Type set to application/json.</p>
              </div>
              <div id="authentication" className="space-y-4 pt-6 border-t border-slate-800/80">
                <h2 className="text-xl font-bold text-white flex items-center gap-2">
                  <Key className="w-5 h-5 text-amber-400" /> Authentication
                </h2>
                <p className="text-xs sm:text-sm text-slate-400 leading-relaxed">
                  Keep your key on the server. Include it in the <code className="text-primary-300 font-mono">Authorization: Bearer</code> header. Create a key in your dashboard.
                </p>
                <div className="p-4 rounded-xl border border-slate-800 bg-slate-900/30 font-mono text-xs text-slate-300 flex items-center justify-between">
                  <span>Authorization: Bearer $SENDPORT_API_KEY</span>
                  <Link href="/login?redirect=/dashboard/api-keys" className="text-primary-400 text-[11px] hover:underline flex items-center gap-1 font-sans">
                    Generate Key <ArrowRight className="w-3 h-3" />
                  </Link>
                </div>
              </div>

              {/* Endpoints Table */}
              <div className="space-y-4 pt-6 border-t border-slate-800/80">
                <h2 className="text-xl font-bold text-white flex items-center gap-2">
                  <Send className="w-5 h-5 text-emerald-400" /> Key Endpoints
                </h2>
                <div className="space-y-3">
                  {[
                    { id:"send-email", method:"POST", path:"/emails/send", desc:"Include from, to, subject and either html or text." },
                    { id:"domains-api", method:"POST", path:"/domains/verify", desc:"Check the DNS records for a domain by domainId or name." },
                    { id:"audiences-api", method:"POST", path:"/audiences", desc:"Provide a name and an optional description to create a list." },
                    { id:"link-checker-api", method:"POST", path:"/tools/link-checker", desc:"Pass html to flag placeholders and insecure links." },
                    { id:"usage-api", method:"GET", path:"/usage", desc:"Check the plan, daily quota and sends for the workspace." },
                  ].map((ep) => (
                    <div id={ep.id} key={ep.path} className="p-4 rounded-xl border border-slate-800 bg-slate-950 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <span className={`px-2 py-1 rounded text-[10px] font-extrabold ${ep.method === "POST" ? "bg-emerald-500/20 text-emerald-400 border border-emerald-500/30" : "bg-sky-500/20 text-sky-400 border border-sky-500/30"}`}>
                          {ep.method}
                        </span>
                        <code className="text-xs font-mono text-white font-bold">{ep.path}</code>
                      </div>
                      <span className="text-xs text-slate-400">{ep.desc}</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Playground CTA */}
              <div className="p-6 rounded-2xl border border-primary-500/30 bg-gradient-to-r from-primary-950/40 to-slate-950 flex flex-col sm:flex-row items-center justify-between gap-4">
                <div className="space-y-1 text-center sm:text-left">
                  <h3 className="text-sm font-bold text-white flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-primary-400" /> Try It in the Interactive Playground
                  </h3>
                  <p className="text-xs text-slate-400">
                    Send test emails right inside your browser without touching code.
                  </p>
                </div>
                <Link
                  href="/login?redirect=/dashboard/playground"
                  className="rounded-xl bg-white px-5 py-2.5 text-xs font-semibold text-black hover:bg-slate-200 transition-all shrink-0"
                >
                  Open Playground
                </Link>
              </div>
            </div>
          </div>
        </section>
      </main>

      <Footer dark={true} />
    </div>
  );
}
