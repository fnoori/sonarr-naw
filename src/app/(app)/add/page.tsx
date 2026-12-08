import type { Metadata } from "next";
import { Suspense } from "react";
import { AddShows, type AddFormData } from "@/components/add/add-shows";
import { AppHeader } from "@/components/app-header";
import { ErrorPanel } from "@/components/error-panel";
import { getQualityProfiles, getRootFolders, getTags, requireConnection, SonarrError } from "@/lib/sonarr/client";

export const metadata: Metadata = { title: "Add a show" };

const header = <AppHeader back={{ href: "/", label: "Library" }} />;

export default function AddPage() {
  return (
    <Suspense fallback={<AddSkeleton />}>
      <Add />
    </Suspense>
  );
}

async function Add() {
  const conn = await requireConnection();
  let data: AddFormData;
  try {
    const [rootFolders, profiles, tags] = await Promise.all([getRootFolders(conn), getQualityProfiles(conn), getTags(conn)]);
    data = {
      rootFolders: rootFolders.map((f) => ({ path: f.path, freeSpace: f.freeSpace ?? null, accessible: f.accessible !== false })),
      profiles: profiles.map((p) => ({ id: p.id, name: p.name })),
      tags: tags.map((t) => ({ id: t.id, label: t.label })).sort((a, b) => a.label.localeCompare(b.label)),
    };
  } catch (err) {
    if (!(err instanceof SonarrError)) throw err;
    return (
      <>
        {header}
        <ErrorPanel message={err.message} />
      </>
    );
  }
  return (
    <>
      {header}
      <AddShows data={data} />
    </>
  );
}

function AddSkeleton() {
  return (
    <>
      {header}
      <main className="mx-auto w-full max-w-[1600px] flex-1" aria-busy="true" aria-label="Loading">
        <div className="px-safe pt-6 sm:px-6 sm:pt-8">
          <div className="h-7 w-40 animate-pulse rounded-lg bg-surface-2 sm:h-9" />
          <div className="mt-2.5 h-4 w-64 animate-pulse rounded bg-surface-2" />
          <div className="mt-5 h-12 w-full max-w-2xl animate-pulse rounded-2xl bg-surface-2" />
        </div>
      </main>
    </>
  );
}
