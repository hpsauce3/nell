import type { Metadata } from "next";
import { Bricolage_Grotesque, Lexend } from "next/font/google";
import "@nell/ui/tokens.css";
import "./globals.css";

const lexend = Lexend({
  variable: "--font-body",
  subsets: ["latin"],
  weight: ["400", "600", "700"],
});
const bricolage = Bricolage_Grotesque({
  variable: "--font-heading",
  subsets: ["latin"],
  weight: ["600", "700"],
});

export const metadata: Metadata = {
  title: "Nell",
  description: "Nell for carers and care agencies",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en-GB" className={`${lexend.variable} ${bricolage.variable}`}>
      <body>{children}</body>
    </html>
  );
}
