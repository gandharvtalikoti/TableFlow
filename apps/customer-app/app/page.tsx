export default function HomePage() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-4 p-8 text-center">
      <span className="text-4xl">🍽️</span>
      <h1 className="text-2xl font-bold text-brand">TableFlow — Customer App</h1>
      <p className="max-w-md text-neutral-600">
        Scaffold ready. This is the web app customers open after scanning a table QR code.
      </p>
    </main>
  );
}
