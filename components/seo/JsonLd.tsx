import type { Metadata } from "next";
import { siteConfig } from "@/lib/config/site";
import { HOMEPAGE_FAQS } from "@/lib/content/faqs";

export const origin = siteConfig.canonicalOrigin;
export const publisher = { "@id": origin + "/#organization" };
const website = { "@id": origin + "/#website" };
export const socialImage = origin + "/opengraph-image";

export function pageMeta(path: string, title: string, description: string): Metadata {
  const url = origin + path;
  return {
    title, description, alternates: { canonical: url },
    openGraph: { title, description, url, siteName: siteConfig.name, type: "website", locale:"en_US",
      images:[{url:socialImage,width:1200,height:630,alt:siteConfig.name}] },
    twitter: { card:"summary_large_image",title,description,images:[socialImage] },
  };
}

export function Schema({nodes}:{nodes: object[]}) {
  return <script type="application/ld+json" dangerouslySetInnerHTML={{__html:
    JSON.stringify({"@context":"https://schema.org","@graph":nodes}).replace(/</g,"\\u003c")
  }}/>;
}

export function SendportJsonLd() {
  return <Schema nodes={[
    { "@type":"Organization", ...publisher, name:siteConfig.name, alternateName:"Sendport",
      url:origin+"/", logo:{"@type":"ImageObject",url:origin+"/sendport-logo.png",width:1024,height:1024},
      email:siteConfig.supportEmail, description:siteConfig.description,
      contactPoint:{"@type":"ContactPoint", contactType:"customer support",email:siteConfig.supportEmail,url:origin+"/contact"}
    },
    { "@type":"WebSite", ...website, url:origin+"/",name:siteConfig.name,alternateName:"Sendport", publisher, inLanguage:"en" }
  ]}/>;
}

export function HomeSchema() {
  return <Schema nodes={[
    { "@type":"WebPage", "@id":origin+"/#page", name:"Email delivery for developers", url:origin+"/", isPartOf:website, publisher, mainEntity:{"@id":origin+"/#app"} },
    { "@type":"SoftwareApplication", "@id":origin+"/#app",name:siteConfig.name, url:origin+"/",publisher,
      description:siteConfig.description,applicationCategory:"DeveloperApplication",operatingSystem:"Web",
      offers:siteConfig.pricingTiers.map(p=>({"@type":"Offer",name:p.name,url:origin+"/pricing",price:p.price.USD,priceCurrency:"USD",description:p.dailyLimit})) },
    { "@type":"FAQPage", "@id":origin+"/#questions",mainEntity:HOMEPAGE_FAQS.map(({q,a})=>({"@type":"Question",name:q,acceptedAnswer:{"@type":"Answer",text:a}})) }
  ]}/>;
}

export function pageNodes(path:string,name:string,type="WebPage",blogPost=false) {
  const url = origin+path;
  const trail = [["Home","/"], ...(blogPost?[["Blog","/blog"]]:[]), [name,path]];
  return [
    {"@type":type,"@id":url+"#page", name,url,publisher,isPartOf:website,inLanguage:"en",
      breadcrumb:{"@id":url+"#breadcrumb"},...(type==="AboutPage"?{about:publisher}:{})},
    {"@type":"BreadcrumbList","@id":url+"#breadcrumb",itemListElement:trail.map(([label,slug],i)=>({
      "@type":"ListItem",position:i+1,name:label,item:origin+slug
    }))}
  ];
}
