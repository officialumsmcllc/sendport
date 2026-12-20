import { BLOG_POSTS } from "@/lib/blog/posts";
import { siteConfig } from "@/lib/config/site";

export const dynamic = "force-static";

export function GET() {
  const origin = siteConfig.canonicalOrigin;
  const paths = ["", "features", "pricing", "docs", "blog", "about", "contact", "startups", "security",
    "status", "terms", "privacy", "refund", "integrations/wordpress", "integrations/shopify",
    ...["resend","sendgrid","postmark","mailgun","aws-ses","brevo"].map(name=>"vs/"+name+"-alternative"),
    ...BLOG_POSTS.map(post=>"blog/"+encodeURIComponent(post.slug))];
  const xml = paths.map(path=>"<url><loc>"+origin+"/"+path+"</loc></url>").join("\n");
  return new Response('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'+xml+'\n</urlset>',
    {headers:{"Content-Type":"application/xml; charset=utf-8"}});
}
