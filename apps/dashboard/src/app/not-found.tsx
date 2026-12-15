import Link from 'next/link';

export default function NotFound() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-4 p-4 text-center">
      <p className="text-6xl font-bold text-primary">404</p>
      <p className="text-muted-foreground">Diese Seite existiert nicht.</p>
      <Link href="/" className="text-primary hover:underline">
        Zur Startseite
      </Link>
    </main>
  );
}
