import { pageMeta, pageNodes, Schema } from "@/components/seo/JsonLd";

const path = "/pricing";
const title = "Email API pricing and sending limits";
export const metadata = pageMeta(path, title, "Compare Starter, Growth and Scale Pro daily sending limits, domain allowances and top-up pricing in your preferred currency.");

export default function Layout({ children }: { children: React.ReactNode }) {
  return <><Schema nodes={pageNodes(path, title, "WebPage")}/>{children}</>;
}
