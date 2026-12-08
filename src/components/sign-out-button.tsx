import { signOut } from "@/app/login/actions";
import { LogOutIcon } from "./icons";

export function SignOutButton() {
  return (
    <form action={signOut}>
      <button
        type="submit"
        aria-label="Sign out"
        title="Sign out"
        className="tap flex size-10 items-center justify-center rounded-full text-muted hover:bg-surface-2 hover:text-foreground"
      >
        <LogOutIcon className="size-[18px]" />
      </button>
    </form>
  );
}
