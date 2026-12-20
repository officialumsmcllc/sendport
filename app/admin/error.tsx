"use client";

import Link from "next/link";
import { useEffect } from "react";

export default function AdminError({ error, reset }: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => { console.error("Admin page failed", error); }, [error]);

  return (
    <section className="sp-admin-card p-6 space-y-4" role="alert">
      <h1>Couldn’t load this page</h1>
      <p>Try again or open another section from the menu.</p>
      <div className="flex flex-wrap gap-3">
        <button className="sp-admin-btn sp-admin-primary" onClick={reset}>Try again</button>
        <Link className="sp-admin-btn" href="/dashboard">Customer dashboard</Link>
      </div>
    </section>
  );
}
