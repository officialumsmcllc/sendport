import { pageMeta, pageNodes, Schema } from "@/components/seo/JsonLd";

const path = "/about";
const title = "About GetSendport";
export const metadata = pageMeta(path, title, "Learn about the team and goals behind GetSendport and the email delivery tools we build for developers.");

export default function Layout({ children }: { children: React.ReactNode }) {
  return <><Schema nodes={pageNodes(path, title, "AboutPage")}/>{children}</>;
}
