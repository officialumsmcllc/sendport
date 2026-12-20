import { pageMeta, pageNodes, Schema } from "@/components/seo/JsonLd";

const path = "/vs/postmark-alternative";
const title = "GetSendport vs Postmark for transactional email";
export const metadata = pageMeta(path, title, "Compare Postmark and GetSendport for email delivery. Review sending limits, developer tools, pricing and migration considerations.");

export default function Layout({ children }: { children: React.ReactNode }) {
  return <><Schema nodes={pageNodes(path, title, "WebPage")}/>{children}</>;
}
