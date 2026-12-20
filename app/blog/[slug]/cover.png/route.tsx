import { ImageResponse } from "next/og";
import { BLOG_POSTS } from "@/lib/blog/posts";

export const dynamic = "force-static";
export function generateStaticParams() { return BLOG_POSTS.map(({slug})=>({slug})); }

export async function GET(_request: Request, {params}:{params:Promise<{slug:string}>}) {
  const {slug} = await params;
  const post = BLOG_POSTS.find(p=>p.slug===slug);
  if (!post) return new Response(null,{status:404});
  return new ImageResponse(
    <div style={{display:"flex",flexDirection:"column",justifyContent:"space-between",padding:72,width:"100%",height:"100%",color:"white",background:"linear-gradient(120deg,#060910,#10295f)"}}>
      <div style={{display:"flex",fontSize:36,color:"#85baff"}}>GetSendport  /  {post.category}</div>
      <div style={{display:"flex",fontSize:63,lineHeight:1.1,letterSpacing:"-2px",fontWeight:700}}>{post.title}</div>
      <div style={{display:"flex",fontSize:26,color:"#b8c7de"}}>getsendport.com/blog</div>
    </div>, { width:1200,height:630 }
  );
}
