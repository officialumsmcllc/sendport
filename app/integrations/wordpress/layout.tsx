import { pageMeta, pageNodes, Schema } from "@/components/seo/JsonLd";

const path = "/integrations/wordpress";
const title = "WordPress SMTP integration";
export const metadata = pageMeta(path, title, "Connect WordPress and WooCommerce to GetSendport. Download the plugin, configure your sender and test email delivery.");

export default function Layout({ children }: { children: React.ReactNode }) {
  return <><Schema nodes={pageNodes(path, title, "WebPage")}/>{children}</>;
}
