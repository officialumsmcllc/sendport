import { pageMeta, pageNodes, Schema } from "@/components/seo/JsonLd";

const path = "/refund";
const title = "Refund and cancellation policy";
export const metadata = pageMeta(path, title, "Review GetSendport subscription cancellations, refund eligibility and how to request billing support.");

export default function Layout({ children }: { children: React.ReactNode }) {
  return <><Schema nodes={pageNodes(path, title, "WebPage")}/>{children}</>;
}
