import type { Metadata } from "next";

import "./globals.css";

export const metadata: Metadata = {
  title: "JobApplyPilot",
  description: "Local human-in-the-loop job application automation"
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
