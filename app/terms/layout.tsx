import { pageMeta, pageNodes, Schema } from "@/components/seo/JsonLd";

const path = "/terms";
const title = "Terms of service";
export const metadata = pageMeta(path, title, "Read the terms for using GetSendport, including account responsibilities, acceptable email use and billing.");

export default function Layout({ children }: { children: React.ReactNode }) {
  return <><Schema nodes={pageNodes(path, title, "WebPage")}/>{children}</>;
}
