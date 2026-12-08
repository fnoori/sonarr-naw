"use client";

import { useActionState } from "react";
import { useSearchParams } from "next/navigation";
import { signIn, type LoginState } from "./actions";

const initialState: LoginState = {};

const plain = { autoCapitalize: "none", autoCorrect: "off", spellCheck: false } as const;

/**
 * hasFixedUrl means SONARR_URL is set, so the address field is hidden.
 * needsUrl means the visitor is on the internet and SONARR_URL isn't set, so signing in can't work.
 */
export function LoginForm({ hasFixedUrl, needsUrl }: { hasFixedUrl: boolean; needsUrl: boolean }) {
  const [state, formAction, pending] = useActionState(signIn, initialState);
  const expired = useSearchParams().get("expired") === "1";
  const error = state.error ?? (expired ? "Your Sonarr sign-in is no longer valid. Sign in again." : undefined);

  if (needsUrl) {
    return (
      <div className="space-y-2 text-sm">
        <p className="font-medium">Sign-in from outside your home network is turned off.</p>
        <p className="text-muted">
          To turn it on, set <code className="font-mono text-foreground">SONARR_URL</code> in the app&apos;s .env file on your server, then restart it.
        </p>
      </div>
    );
  }

  return (
    <form action={formAction} className="space-y-5">
      {!hasFixedUrl && (
        <div className="space-y-1.5">
          <label htmlFor="url" className="block text-sm font-medium">
            Sonarr address
          </label>
          <input
            id="url"
            name="url"
            type="text"
            inputMode="url"
            autoComplete="url"
            {...plain}
            required
            placeholder="http://192.168.1.50:8989"
            defaultValue={state.url}
            className="input"
          />
          <p className="text-xs text-muted">Include the port, and the URL base if you set one.</p>
        </div>
      )}

      <div className="space-y-1.5">
        <label htmlFor="username" className="block text-sm font-medium">
          Username
        </label>
        <input
          id="username"
          name="username"
          type="text"
          autoComplete="username"
          {...plain}
          required
          defaultValue={state.username}
          className="input"
        />
      </div>
      <div className="space-y-1.5">
        <label htmlFor="password" className="block text-sm font-medium">
          Password
        </label>
        <input id="password" name="password" type="password" autoComplete="current-password" required className="input" />
        <p className="text-xs text-muted">The same ones you use to sign in to Sonarr itself.</p>
      </div>

      {error && (
        <p role="alert" className="rounded-xl bg-red-500/10 px-4 py-3 text-sm text-red-700 dark:text-red-300">
          {error}
        </p>
      )}

      <button type="submit" disabled={pending} className="btn-primary w-full">
        {pending ? "Signing in…" : "Sign in"}
      </button>
    </form>
  );
}
