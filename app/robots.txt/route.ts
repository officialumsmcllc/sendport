import { siteConfig } from "@/lib/config/site";

export const dynamic = "force-static";

export function GET() {
  return new Response(`User-agent: *
Allow: /
Disallow: /api/
Disallow: /admin
Disallow: /dashboard

Sitemap: ${siteConfig.canonicalOrigin}/sitemap.xml
`, { headers: { "Content-Type":"text/plain; charset=utf-8" } });
}
