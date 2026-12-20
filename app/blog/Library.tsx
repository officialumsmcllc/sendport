"use client";

import { useState } from "react";
import { ArrowUpRight, Search } from "lucide-react";
import Link from "next/link";
import type { BlogPost } from "@/lib/blog/posts";

export default function Library({posts}:{posts:Omit<BlogPost,"content"|"author">[]}) {
  const [query,setQuery] = useState("");
  const [category,setCategory] = useState("All");
  const topics = ["All",...new Set(posts.map(p=>p.category))];
  const filtered = posts.filter(p=>(category==="All"||p.category===category)&&
    [p.title,p.excerpt,p.category,...p.tags].join(" ").toLowerCase().includes(query.trim().toLowerCase()));
  return <>
    <div className="sp-blog-tools">
      <div className="sp-languages">{topics.map(topic=><button key={topic} aria-pressed={topic===category} onClick={()=>setCategory(topic)}>{topic}</button>)}</div>
      <label><Search size={18}/><input value={query} onChange={e=>setQuery(e.target.value)} type="search" aria-label="Search articles" placeholder="Search articles"/></label>
    </div>
    <div className="sp-catalog">
      {filtered.map(p=><Link key={p.slug} className={p.featured&&category==="All"&&!query?"sp-featured":""} href={"/blog/"+p.slug}>
        <span>{p.category}</span>
        <h2>{p.title}</h2>
        <p>{p.excerpt}</p>
        <small><time dateTime={new Date(p.date+" UTC").toISOString().slice(0,10)}>{p.date}</time> · {p.readTime}<ArrowUpRight size={19}/></small>
      </Link>)}
    </div>
    {!filtered.length&&<p role="status">No articles found. <button className="underline" onClick={()=>{setQuery("");setCategory("All")}}>Clear filters</button></p>}
    <div className="sp-bottom"><h2>Try the email API</h2><Link className="sp-button sp-primary" href="/signup">Start for free</Link></div>
  </>;
}
