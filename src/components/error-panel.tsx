import Link from "next/link";

export function ErrorPanel({ title = "Couldn't load from Sonarr", message }: { title?: string; message: string }) {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col items-center justify-center px-safe py-16 text-center">
      <div className="flex size-12 items-center justify-center rounded-full bg-red-500/10 text-xl text-red-500" aria-hidden="true">
        !
      </div>
      <h1 className="mt-4 text-lg font-semibold">{title}</h1>
      <p className="mt-1 text-sm text-muted">{message}</p>
      <Link href="/" className="btn-primary mt-6">
        Try again
      </Link>
    </main>
  );
}
