import { pageMeta, pageNodes, Schema } from "@/components/seo/JsonLd";

const path = "/contact";
const title = "Contact GetSendport support";
export const metadata = pageMeta(path, title, "Get help with your sending domain, API integration, account or billing. Find the right way to contact the GetSendport team.");

export default function Layout({ children }: { children: React.ReactNode }) {
  return <><Schema nodes={pageNodes(path, title, "ContactPage")}/>{children}</>;
}
