import { pageMeta, pageNodes, Schema } from "@/components/seo/JsonLd";

const path = "/vs/aws-ses-alternative";
const title = "GetSendport vs Amazon SES for transactional email";
export const metadata = pageMeta(path, title, "Compare Amazon SES and GetSendport for email delivery. Review sending limits, developer tools, pricing and migration considerations.");

export default function Layout({ children }: { children: React.ReactNode }) {
  return <><Schema nodes={pageNodes(path, title, "WebPage")}/>{children}</>;
}
