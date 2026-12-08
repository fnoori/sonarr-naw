import { signOut } from "@/app/login/actions";
import { findConnection } from "@/lib/sonarr/client";
import { LogOutIcon } from "../icons";

/** Sidebar sign-out row. Hidden when Sonarr is set by environment variables. */
export async function SignOutItem() {
  const conn = await findConnection();
  if (conn?.source !== "session") return null;
  return (
    <form action={signOut}>
      <button
        type="submit"
        title="Sign out"
        className="flex h-10 w-full items-center gap-3 overflow-hidden rounded-xl px-3 text-sm font-medium text-muted transition-colors hover:bg-surface-2 hover:text-foreground"
      >
        <LogOutIcon className="size-5 shrink-0" />
        <span className="truncate transition-opacity duration-150 sidebar-collapsed:opacity-0">Sign out</span>
      </button>
    </form>
  );
}
