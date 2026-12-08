import Link from "next/link";

export default function NotFound() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center px-safe py-20 text-center">
      <h1 className="text-lg font-semibold">Not found</h1>
      <p className="mt-1 text-sm text-muted">That show isn&apos;t in Sonarr.</p>
      <Link href="/" className="btn-primary mt-6">
        All shows
      </Link>
    </main>
  );
}
