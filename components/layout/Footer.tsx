import Link from "next/link";
import { SendportLogo } from "@/components/brand/Logo";
import { siteConfig } from "@/lib/config/site";

const groups = {
  Product: { Features:"/features", Pricing:"/pricing", Startups:"/startups", Security:"/security", "System status":"/status" },
  Developers: { Documentation:"/docs", Blog:"/blog", WordPress:"/integrations/wordpress", Shopify:"/integrations/shopify", GitHub:siteConfig.social.github },
  Compare: { Resend:"/vs/resend-alternative", SendGrid:"/vs/sendgrid-alternative", Postmark:"/vs/postmark-alternative", Mailgun:"/vs/mailgun-alternative", "Amazon SES":"/vs/aws-ses-alternative", Brevo:"/vs/brevo-alternative" },
  Company: { About:"/about", Contact:"/contact", Privacy:"/privacy", Terms:"/terms", Refunds:"/refund" },
};

export function Footer(_props: {dark?:boolean}) {
  return <footer className="sp-footer">
    <div className="sp-wrap">
      <div className="sp-columns">
        <div><Link href="/" className="sp-wordmark"><SendportLogo size={30} showText={false}/>GetSendport</Link>
          <p>Email API and SMTP relay for developers.</p>
          <a href={"mailto:"+siteConfig.supportEmail}>{siteConfig.supportEmail}</a>
        </div>
        {Object.entries(groups).map(([name,items])=><div key={name}>
          <h2>{name}</h2>
          {Object.entries(items).map(([label,url])=><Link href={url} key={url}>{label}</Link>)}
        </div>)}
      </div>
      <div className="sp-footnote"><span>© {new Date().getUTCFullYear()} GetSendport</span>
        <a href={siteConfig.social.linkedin}>LinkedIn</a><a href={siteConfig.social.twitter}>X</a><a href={siteConfig.social.facebook}>Facebook</a>
      </div>
    </div>
  </footer>;
}
