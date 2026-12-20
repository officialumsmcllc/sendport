export interface FaqItem { q: string; a: string }
export const HOMEPAGE_FAQS: FaqItem[] = [
  { q: "How many emails can I send for free?", a: "Starter includes 100 emails a day and one verified sending domain. You can use the REST API or SMTP relay." },
  { q: "Do I need my own domain?", a: "Yes. Add your domain and publish the DNS records shown in your dashboard. Once verification succeeds, you can send from an address on that domain." },
  { q: "Can I use WordPress, WooCommerce or Laravel?", a: "Yes. Use the WordPress integration or enter the SMTP credentials from your dashboard in your application’s mail settings." },
  { q: "Can I build my emails with React?", a: "Yes. Render your React Email component to HTML on your server and pass the result in the API request. You can preview example layouts on this page." },
  { q: "How can I check whether an email arrived?", a: "Open Email logs to check delivery and bounce events. A delivered status means the receiving server accepted the message. Inbox placement also depends on the recipient’s provider and your sending practices." },
  { q: "Where can I see payment options?", a: "Open Billing in your workspace to see the payment methods available for your plan and region." },
];
