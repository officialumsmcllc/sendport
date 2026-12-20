import { pageMeta, pageNodes, Schema } from "@/components/seo/JsonLd";

const path = "/privacy";
const title = "Privacy policy";
export const metadata = pageMeta(path, title, "Learn what information GetSendport collects, how it is used, and how to contact us about privacy.");

export default function Layout({ children }: { children: React.ReactNode }) {
  return <><Schema nodes={pageNodes(path, title, "WebPage")}/>{children}</>;
}
