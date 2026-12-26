import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  const isPublic = process.env.SITE_PUBLIC === "true";

  return {
    rules: {
      userAgent: "*",
      disallow: isPublic ? [] : "/",
    },
  };
}
