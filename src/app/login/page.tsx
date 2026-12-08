import type { Metadata } from "next";
import { Suspense } from "react";
import { LoginForm } from "./login-form";
import { Logo } from "@/components/logo";
import { connection } from "next/server";
import { envSonarrUrl } from "@/lib/config";
import { isPublicRequest } from "@/lib/request";

export const metadata: Metadata = { title: "Sign in to Sonarr" };

export default function LoginPage() {
  return (
    <main className="flex flex-1 items-center justify-center px-4 py-10 pt-safe">
      <div className="w-full max-w-sm">
        <div className="mb-8 flex flex-col items-center text-center">
          <Logo className="size-14" />
          <h1 className="mt-4 text-2xl font-semibold tracking-tight">Sign in to Sonarr</h1>
          <p className="mt-1 text-sm text-muted">Use the same username and password as Sonarr. Your password is never saved.</p>
        </div>
        <div className="rounded-3xl border border-line bg-surface p-5 shadow-sm sm:p-6">
          <Suspense>
            <LoginFormLoader />
          </Suspense>
        </div>
      </div>
    </main>
  );
}

/** Reads SONARR_URL at request time, so the Docker image's environment applies rather than the build's. */
async function LoginFormLoader() {
  await connection();
  const hasFixedUrl = Boolean(envSonarrUrl());
  return <LoginForm hasFixedUrl={hasFixedUrl} needsUrl={!hasFixedUrl && (await isPublicRequest())} />;
}
