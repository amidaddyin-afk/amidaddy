"use client";

import Photo from "@/components/Photo";
import {
  startTransition,
  useActionState,
  useEffect,
  useState,
  type FormEvent,
} from "react";
import { signOutAction, type AuthActionState } from "./actions";
import {
  sendAdminCodeAction,
  verifyAdminCodeAction,
} from "./admin-verify-actions";
import { createDeviceKey, renewDevice } from "./device-key";
import { keepInForm } from "./form-action";

const initialState: AuthActionState = {};
const verifyAction = keepInForm(verifyAdminCodeAction);
const sendAction = keepInForm(sendAdminCodeAction);

export function AdminVerifyForm({
  email,
  next,
  knownDevice,
  codeSent,
}: {
  email: string;
  next: string;
  /** This login passed a code before, so the browser can prove itself alone. */
  knownDevice: boolean;
  codeSent: boolean;
}) {
  const [checking, setChecking] = useState(knownDevice);
  const [offline, setOffline] = useState(false);
  const [keyError, setKeyError] = useState("");
  const [state, verify, verifying] = useActionState(verifyAction, initialState);
  const [sendState, send, sending] = useActionState(sendAction, initialState);
  const sent = codeSent || Boolean(sendState.message);

  useEffect(() => {
    if (!checking) return;
    let active = true;
    void renewDevice().then((result) => {
      if (!active) return;
      if (result === "ok") window.location.replace(next);
      else if (result === "offline") setOffline(true);
      else setChecking(false);
    });
    return () => {
      active = false;
    };
  }, [checking, next]);

  // The form is method="post" so that a submit before the page has finished
  // loading never puts the code in the address.
  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    setKeyError("");
    try {
      formData.set("publicKey", await createDeviceKey());
    } catch {
      setKeyError(
        "This browser cannot keep a sign-in key. Turn off private browsing and try again.",
      );
      return;
    }
    startTransition(() => verify(formData));
  }

  return (
    <main data-surface="commerce" className="auth-shell">
      <aside className="auth-aside" aria-hidden="true">
        <Photo
          src="/combos/discovery-4x20ml/glass-portrait.webp"
          alt=""
          fill
          sizes="(max-width: 1024px) 0px, 45vw"
          className="object-cover"
        />
      </aside>
      <div className="auth-panel border-line bg-raised border p-7 sm:p-9">
        <p className="text-accent mb-3 text-xs tracking-[0.2em] uppercase">
          Amidaddy™ admin
        </p>
        <h1 className="font-cinzel text-fg mb-3 text-2xl">
          {checking ? "Checking this device" : "Confirm it’s you"}
        </h1>
        {checking ? (
          <p className="text-muted text-sm" role="status">
            {offline ? (
              <>
                No connection.{" "}
                <button
                  type="button"
                  className="text-accent underline"
                  onClick={() => window.location.reload()}
                >
                  Try again
                </button>
              </>
            ) : (
              "One moment."
            )}
          </p>
        ) : (
          <>
            <p className="text-muted mb-6 text-sm">
              {sent ? (
                <>
                  We sent a 6-digit code to <strong>{email}</strong>. This
                  device then stays signed in.
                </>
              ) : (
                <>
                  Get a 6-digit code at <strong>{email}</strong> to open the
                  admin portal on this device.
                </>
              )}
            </p>
            {sent && (
              <form method="post" onSubmit={handleSubmit}>
                <input type="hidden" name="next" value={next} />
                <input
                  name="code"
                  aria-label="6-digit code"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  required
                  autoFocus
                  placeholder="000000"
                  className="checkout-input mb-3 w-full text-center tracking-[0.5em]"
                />
                {(keyError || state.error) && (
                  <p className="mb-4 text-sm text-red-700" role="alert">
                    {keyError || state.error}
                  </p>
                )}
                <button
                  disabled={verifying}
                  className="btn-gold w-full disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {verifying ? "Checking" : "Open admin portal"}
                </button>
              </form>
            )}
            <form action={send} className={sent ? "mt-5" : undefined}>
              {sendState.message && (
                <p className="text-accent mb-2 text-sm" role="status">
                  {sendState.message}
                </p>
              )}
              {sendState.error && (
                <p className="mb-2 text-sm text-red-700" role="alert">
                  {sendState.error}
                </p>
              )}
              <button
                disabled={sending}
                className={
                  sent
                    ? "text-muted hover:text-accent text-sm underline disabled:opacity-60"
                    : "btn-gold w-full disabled:cursor-not-allowed disabled:opacity-60"
                }
              >
                {sending
                  ? "Sending"
                  : sent
                    ? "Send a new code"
                    : "Email me a code"}
              </button>
            </form>
            <form action={signOutAction} className="mt-5">
              <button className="text-muted hover:text-accent text-sm underline">
                Use another account
              </button>
            </form>
          </>
        )}
      </div>
    </main>
  );
}
