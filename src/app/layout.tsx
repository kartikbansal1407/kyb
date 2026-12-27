import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "KYB",
  description: "Local business management",
  robots: { index: false, follow: false }
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en-IN">
      <head>
        <meta name="color-scheme" content="light dark" />
      </head>
      <body>{children}</body>
    </html>
  );
}
