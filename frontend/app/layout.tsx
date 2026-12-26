import type { Metadata } from 'next';
import Link from 'next/link';
import './globals.css';

export const metadata: Metadata = { title: 'Job Tracker', description: 'Acompanhamento de candidaturas' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR">
      <body>
        <header className="topbar">
          <Link href="/" className="brand">Job Tracker</Link>
          <nav>
            <Link href="/">Candidaturas</Link>
            <Link href="/activity">Atividade</Link>
            <Link href="/applications/new" className="btn primary small">+ Nova</Link>
          </nav>
        </header>
        <main className="container">{children}</main>
      </body>
    </html>
  );
}
