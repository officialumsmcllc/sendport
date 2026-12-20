import { pageMeta, pageNodes, Schema } from "@/components/seo/JsonLd";

const path = "/vs/brevo-alternative";
const title = "GetSendport vs Brevo for transactional email";
export const metadata = pageMeta(path, title, "Compare Brevo and GetSendport for email delivery. Review sending limits, developer tools, pricing and migration considerations.");

export default function Layout({ children }: { children: React.ReactNode }) {
  return <><Schema nodes={pageNodes(path, title, "WebPage")}/>{children}</>;
}
