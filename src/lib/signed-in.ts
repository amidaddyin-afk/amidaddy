/** Asks the server, because the login cookie cannot be read in the browser.
 *  Only for choosing what to show: every protected action checks again. */
export async function fetchSignedIn() {
  try {
    const response = await fetch("/api/session", { cache: "no-store" });
    if (!response.ok) return false;
    return (
      ((await response.json()) as { signedIn?: boolean }).signedIn === true
    );
  } catch {
    return false;
  }
}
