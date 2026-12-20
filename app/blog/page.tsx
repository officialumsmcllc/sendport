import { Navbar } from "@/components/layout/Navbar";
import { Footer } from "@/components/layout/Footer";
import { BLOG_POSTS } from "@/lib/blog/posts";
import { origin, pageMeta, pageNodes, Schema } from "@/components/seo/JsonLd";
import Library from "./Library";

export const metadata = pageMeta("/blog","Email delivery guides and engineering blog","Learn how to set up email authentication, integrate a transactional email API, compare providers and troubleshoot delivery problems.");

export default function BlogPage() {
  const posts = BLOG_POSTS.map(({slug,title,excerpt,date,readTime,category,tags,featured})=>({
    slug,title,excerpt,date,readTime,category,tags,featured
  })).sort((a,b)=>Number(!!b.featured)-Number(!!a.featured)|| Date.parse(b.date)-Date.parse(a.date));
  return <div className="sp-public sp-inner sp-blog">
    <Schema nodes={[...pageNodes("/blog","Blog","CollectionPage"),{
      "@type":"ItemList",itemListElement:posts.map((post,i)=>({"@type":"ListItem",position:i+1,url:origin+"/blog/"+post.slug,name:post.title}))
    }]}/>
    <Navbar/>
    <main id="sp-main" className="sp-wrap">
      <h1>Email delivery guides</h1>
      <p>Integration tutorials, provider comparisons and help with the messages that bounced.</p>
      <Library posts={posts}/>
    </main>
    <Footer/>
  </div>;
}
