import { pageMeta, pageNodes, Schema } from "@/components/seo/JsonLd";

const path = "/docs";
const title = "Email API documentation and code examples";
export const metadata = pageMeta(path, title, "Send your first email with curl, Node.js, Python or Go. Find authentication instructions, request examples and API endpoints.");

export default function Layout({ children }: { children: React.ReactNode }) {
  return <><Schema nodes={pageNodes(path, title, "WebPage")}/>{children}</>;
}
