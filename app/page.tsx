import { pageMeta, HomeSchema } from "@/components/seo/JsonLd";
import { siteConfig } from "@/lib/config/site";
import Home from "@/components/landing/Home";

export const metadata = pageMeta("/", "Email API and SMTP relay for developers | GetSendport", siteConfig.description);

export default function Page() {
  return <><HomeSchema/><Home/></>;
}
