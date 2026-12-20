import { pageMeta, pageNodes, Schema } from "@/components/seo/JsonLd";

const path = "/status";
const title = "Service status";
export const metadata = pageMeta(path, title, "Check the current response of the GetSendport web service from your browser and see which delivery services are monitored.");

export default function Layout({ children }: { children: React.ReactNode }) {
  return <><Schema nodes={pageNodes(path, title, "WebPage")}/>{children}</>;
}
