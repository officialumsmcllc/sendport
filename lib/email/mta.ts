export function mtaConfig() {
  const url = new URL(process.env.MTA_SERVER_URL || "https://mail.getsendport.com");
  const key = process.env.MTA_SECRET_KEY?.trim();
  if (url.protocol !== "https:" || url.username || url.password || !key || key.length < 32) {
    throw new Error("Configure a verified HTTPS mail server and a strong MTA_SECRET_KEY.");
  }
  return { mtaServerUrl: url.origin, mtaSecretKey: key };
}
