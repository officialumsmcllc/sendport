// Run from the project root after npm run build. No database or network needed.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = ".next/server/app";
const origin = "https://getsendport.com";
const read = file => fs.readFileSync(path.join(root, file), "utf8");
function checkPreview(file) {
  const image = fs.readFileSync(path.join(root, file));
  assert.equal(image.toString("ascii", 1, 4), "PNG", file);
  assert.equal(image.readUInt32BE(16), 1200, file);
  assert.equal(image.readUInt32BE(20), 630, file);
}
checkPreview("opengraph-image.body");
const sitemap = read("sitemap.xml.body");
const urls = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(match => new URL(match[1]));
const paths = new Set(urls.map(url => url.pathname));
assert.equal(urls.length, paths.size, "Duplicate sitemap URL");
assert(read("robots.txt.body").includes("Sitemap: " + origin + "/sitemap.xml"));
for (const route of ["/", "/blog", "/features", "/pricing", "/docs", "/status"]) {
  assert(paths.has(route), "Missing " + route);
}
const titles = new Set();
const descriptions = new Set();
const articlePaths = new Set();
const blogIndex = read("blog.html").replace(/<script\b[^>]*>[\s\S]*?<\/script>/g, "");
for (const url of urls) {
  const route = url.pathname;
  assert.equal(url.origin, origin, route);
  const html = read((route === "/" ? "index" : route) + ".html");
  const nodes = [...html.matchAll(/<script[^>]*type="application\/ld\+json"[^>]*>(.*?)<\/script>/gs)]
    .flatMap(match => JSON.parse(match[1])["@graph"] || []);
  const page = html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/g, "");
  const title = page.match(/<title>([^<]+)<\/title>/)?.[1];
  const description = page.match(/<meta name="description" content="([^"]+)"/)?.[1];
  assert(title && !titles.has(title), route + " missing or duplicate title");
  assert(description && !descriptions.has(description), route + " missing or duplicate description");
  titles.add(title);
  descriptions.add(description);
  const canonical = page.match(/<link rel="canonical" href="([^"]+)"/)?.[1];
  assert(canonical && new URL(canonical).href === url.href, route + " canonical");
  assert(!page.includes("noindex") && !page.includes("api.getsendport.com"), route);
  assert(page.includes('property="og:image"') && page.includes('name="twitter:card"'), route);
  assert.equal((page.match(/<h1\b/g) || []).length, 1, route);
  assert(page.includes("<main"), route);
  const types = new Set(nodes.map(node => node["@type"]));
  for (const type of ["Organization", "WebSite", route === "/" ? "SoftwareApplication" : "BreadcrumbList"]) {
    assert(types.has(type), route + " missing " + type);
  }
  for (const [, href] of page.matchAll(/<a\b[^>]*href="([^"]+)"/g)) {
    if (href.startsWith("#")) assert(page.includes('id="' + href.slice(1) + '"'), route + " " + href);
    if (!href.startsWith("/")) continue;
    const target = new URL(href, origin).pathname;
    if (/^\/(dashboard|login|signup|register|redeem|forgot-password|api)(\/|$)/.test(target)) continue;
    assert(paths.has(target) || fs.existsSync(path.join("public", target)), route + " " + href);
  }
  if (route.startsWith("/blog/")) {
    articlePaths.add(route);
    assert(blogIndex.includes('href="' + route + '"'), route + " missing from blog index");
    const post = nodes.find(node => node["@type"] === "BlogPosting");
    assert(post?.author?.name && post.headline && post.datePublished && post.url === url.href, route);
    assert(page.includes("<article") && page.includes('id="section-'), route);
    checkPreview(path.join(route, "cover.png.body"));
  }
}
const posts = fs.readdirSync(path.join(root, "blog")).filter(file => file.endsWith(".html"));
assert(posts.length > 0);
for (const file of posts) assert(articlePaths.has("/blog/" + file.slice(0, -5)), file);
for (const route of ["login", "signup", "forgot-password", "redeem"]) {
  assert(!paths.has("/" + route) && read(route + ".html").includes("noindex"), route);
}
console.log("Passed SEO checks for", urls.length, "pages including", articlePaths.size, "blog posts.");
