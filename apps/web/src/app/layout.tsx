import './globals.css';
import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'CartGuard — Consumer AI Agent Control Center',
  description: 'Production-grade TypeScript consumer AI shopping agent with Scoped Memory Vault and Strict Human-in-the-Loop Gate.',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className="bg-slate-950 text-slate-100 antialiased selection:bg-emerald-500/30 selection:text-emerald-200">
        {children}
      </body>
    </html>
  );
}
