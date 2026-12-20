import { pageMeta, pageNodes, Schema } from "@/components/seo/JsonLd";

const path = "/vs/resend-alternative";
const title = "GetSendport vs Resend for transactional email";
export const metadata = pageMeta(path, title, "Compare Resend and GetSendport for email delivery. Review sending limits, developer tools, pricing and migration considerations.");

export default function Layout({ children }: { children: React.ReactNode }) {
  return <><Schema nodes={pageNodes(path, title, "WebPage")}/>{children}</>;
}
