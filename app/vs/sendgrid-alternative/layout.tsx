import { pageMeta, pageNodes, Schema } from "@/components/seo/JsonLd";

const path = "/vs/sendgrid-alternative";
const title = "GetSendport vs SendGrid for transactional email";
export const metadata = pageMeta(path, title, "Compare SendGrid and GetSendport for email delivery. Review sending limits, developer tools, pricing and migration considerations.");

export default function Layout({ children }: { children: React.ReactNode }) {
  return <><Schema nodes={pageNodes(path, title, "WebPage")}/>{children}</>;
}
