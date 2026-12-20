import { pageMeta, pageNodes, Schema } from "@/components/seo/JsonLd";

const path = "/features";
const title = "Email API, SMTP and campaign features";
export const metadata = pageMeta(path, title, "Explore domain verification, email templates, delivery logs, audience management and tools for testing your next campaign.");

export default function Layout({ children }: { children: React.ReactNode }) {
  return <><Schema nodes={pageNodes(path, title, "WebPage")}/>{children}</>;
}
