import type { Metadata } from "next";
import { Dancing_Script, Inter, JetBrains_Mono } from "next/font/google";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-jetbrains-mono",
  display: "swap",
});

const dancingScript = Dancing_Script({
  subsets: ["latin"],
  weight: ["600", "700"],
  variable: "--font-script",
  display: "swap",
});

export const metadata: Metadata = {
  title: "CUTWISE — Video & Predicted Neural Response Explorer",
  description:
    "Explore video shots alongside predicted fMRI response patterns (TRIBE v2, fsaverage5).",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${inter.variable} ${jetbrainsMono.variable} ${dancingScript.variable}`}
    >
      <body className="min-h-screen bg-bg text-text font-sans antialiased selection:bg-tint-peach selection:text-text">
        {children}
      </body>
    </html>
  );
}
