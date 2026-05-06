import type { Metadata } from "next";
import "./globals.css";
import { Sidebar } from "@/components/sidebar";

export const metadata: Metadata = {
  title: "Infex — Intelligent Document Search",
  description: "RAG-powered document ingestion and semantic search",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <head>
        <link rel="stylesheet" href="https://api.fontshare.com/v2/css?f[]=satoshi@700,500,400&display=swap" />
      </head>
      <body className="antialiased" style={{ fontFamily: "'Satoshi', sans-serif", backgroundColor: 'var(--color-cream)', color: 'var(--color-charcoal)' }}>
        <div className="flex min-h-screen">
          <Sidebar />
          <main className="flex-1 ml-[72px] lg:ml-[264px] transition-all duration-300">
            <div className="max-w-6xl mx-auto px-8 py-10">
              {children}
            </div>
          </main>
        </div>
      </body>
    </html>
  );
}
