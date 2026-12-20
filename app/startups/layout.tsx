import { pageMeta, pageNodes, Schema } from "@/components/seo/JsonLd";

const path = "/startups";
const title = "Email infrastructure for startups";
export const metadata = pageMeta(path, title, "Explore the GetSendport startup program, eligibility requirements and how to apply for email credits.");

export default function Layout({ children }: { children: React.ReactNode }) {
  return <><Schema nodes={pageNodes(path, title, "WebPage")}/>{children}</>;
}
