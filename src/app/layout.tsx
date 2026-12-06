import type { Metadata } from "next";
import "./globals.css";
import "./quiz-mobile-parity.css";
import "./cheatsheet-mobile.css";

export const metadata: Metadata = {
  title: "CheaTSheeT",
  description: "Prepare for interviews, certifications, and professional development.",
  icons: {
    icon: "/cheatsheet-mark.svg",
    shortcut: "/cheatsheet-mark.svg",
    apple: "/cheatsheet-mark.svg",
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        {children}
      </body>
    </html>
  );
}
