import { pageMeta, pageNodes, Schema } from "@/components/seo/JsonLd";

const path = "/integrations/shopify";
const title = "Shopify email integration";
export const metadata = pageMeta(path, title, "Set up GetSendport for Shopify with a verified sending domain, store notifications and webhook integrations.");

export default function Layout({ children }: { children: React.ReactNode }) {
  return <><Schema nodes={pageNodes(path, title, "WebPage")}/>{children}</>;
}
