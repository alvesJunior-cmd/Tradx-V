/** URL público do site (metadados, sitemap, imagem de partilha). */
export const SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL ||
  (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "") ||
  "https://tradx-v.vercel.app"
).replace(/\/$/, "");
