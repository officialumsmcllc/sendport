import { pageMeta, pageNodes, Schema } from "@/components/seo/JsonLd";

const path = "/security";
const title = "Email and account security";
export const metadata = pageMeta(path, title, "Learn how GetSendport handles sending domain authentication, API access and account security.");

export default function Layout({ children }: { children: React.ReactNode }) {
  return <><Schema nodes={pageNodes(path, title, "WebPage")}/>{children}</>;
}
