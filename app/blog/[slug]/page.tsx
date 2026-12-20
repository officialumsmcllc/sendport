import Link from "next/link";
import { notFound } from "next/navigation";
import { marked } from "marked";
import { Navbar } from "@/components/layout/Navbar";
import { Footer } from "@/components/layout/Footer";
import { BLOG_POSTS } from "@/lib/blog/posts";
import { origin, pageMeta, pageNodes, publisher, Schema } from "@/components/seo/JsonLd";

type Props = { params: Promise<{ slug:string }> };
export function generateStaticParams(){ return BLOG_POSTS.map(({slug})=>({slug})); }

function getArticle(slug:string) {
  const post = BLOG_POSTS.find(p=>p.slug===slug);
  if (!post) notFound();
  const path = "/blog/"+slug;
  return {post,path,date:new Date(post.date+" UTC").toISOString().slice(0,10),image:origin+path+"/cover.png"};
}

export async function generateMetadata({params}:Props){
  const {post,path,date,image} = getArticle((await params).slug);
  const meta = pageMeta(path,post.title,post.excerpt);
  return {...meta, authors:[{name:post.author.name}],
    openGraph:{ ...meta.openGraph,type:"article" as const, publishedTime:date,authors:[post.author.name],section:post.category,tags:post.tags,
      images:[{url:image,alt:post.title,width:1200,height:630}]},
    twitter:{card:"summary_large_image" as const,title:post.title,description:post.excerpt,images:[image]}};
}

export default async function Article({params}:Props) {
  const {post,path,date,image} = getArticle((await params).slug);
  const related = BLOG_POSTS.filter(p=>p.slug!==post.slug).sort((a,b)=>
    Number(b.category===post.category)-Number(a.category===post.category)).slice(0,2);
  // Markdown is bundled, reviewed repository content. Never accept user HTML here.
  const renderer = new marked.Renderer();
  renderer.html = ({text})=>text.replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;");
  const headings: {id:string;label:string}[] = [];
  renderer.heading = function({tokens,depth,text}) {
    const id = "section-"+(headings.length+1);
    const level = Math.max(2, depth);
    headings.push({id,label:text.replace(/[*_\x60]/g,"")});
    return "<h"+level+' id="'+id+'">'+this.parser.parseInline(tokens)+"</h"+level+">";
  };
  const html = marked.parse(post.content,{async:false,gfm:true,renderer})
    .replaceAll("<table>",'<div class="sp-table" tabindex="0"><table>').replaceAll("</table>","</table></div>");
  return <div className="sp-public sp-inner sp-article">
    <Schema nodes={[...pageNodes(path,post.title,"WebPage",true),{
      "@type":"BlogPosting","@id":origin+path+"#article",mainEntityOfPage:{"@id":origin+path+"#page"},
      url:origin+path,headline:post.title,description:post.excerpt,datePublished:date,image:[image],
      inLanguage:"en",articleSection:post.category,keywords:post.tags,publisher,
      author:{"@type":post.author.name==="Sendport Engineering"?"Organization":"Person",name:post.author.name}
    }]}/>
    <Navbar/>
    <main id="sp-main" className="sp-wrap">
      <header><Link href="/blog">All guides</Link> / {post.category}
        <h1>{post.title}</h1><p>{post.excerpt}</p>
        <div>{post.author.name} · <time dateTime={date}>{post.date}</time> · {post.readTime}</div>
      </header>
      <div className="sp-reading">
        <aside><details open><summary>On this page</summary>
          {headings.map(h=><a href={"#"+h.id} key={h.id}>{h.label}</a>)}
        </details></aside>
        <article dangerouslySetInnerHTML={{__html:html}}/>
      </div>
      <div className="sp-bottom"><Link href="/docs">Explore the API documentation</Link><Link href="/signup" className="sp-button sp-primary">Start for free</Link></div>
      <section className="sp-catalog">{related.map(p=><Link href={"/blog/"+p.slug} key={p.slug}><span>{p.category}</span><h2>{p.title}</h2></Link>)}</section>
    </main>
    <Footer/>
  </div>;
}
