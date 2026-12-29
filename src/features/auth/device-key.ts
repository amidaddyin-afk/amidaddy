/** This browser's admin key. It is made non-extractable: scripts can sign with
 *  it but nothing can read it out, so it cannot be sent to another device. */
const STORE = "keys";
const KEY_ID = "admin";
const ALGORITHM = { name: "ECDSA", namedCurve: "P-256" } as const;

function inStore<T>(
  mode: IDBTransactionMode,
  work: (store: IDBObjectStore) => IDBRequest<T>,
) {
  return new Promise<T>((resolve, reject) => {
    const opening = indexedDB.open("amidaddy-admin", 1);
    opening.onupgradeneeded = () => opening.result.createObjectStore(STORE);
    opening.onerror = () => reject(opening.error);
    opening.onsuccess = () => {
      const database = opening.result;
      const transaction = database.transaction(STORE, mode);
      const request = work(transaction.objectStore(STORE));
      transaction.oncomplete = () => {
        database.close();
        resolve(request.result);
      };
      transaction.onabort = () => {
        database.close();
        reject(transaction.error);
      };
    };
  });
}

/** Makes and stores a new key; returns its public half for the server. */
export async function createDeviceKey() {
  const pair = await crypto.subtle.generateKey(ALGORITHM, false, [
    "sign",
    "verify",
  ]);
  await inStore("readwrite", (store) => store.put(pair.privateKey, KEY_ID));
  const { kty, crv, x, y } = await crypto.subtle.exportKey(
    "jwk",
    pair.publicKey,
  );
  return JSON.stringify({ kty, crv, x, y });
}

const base64url = (bytes: ArrayBuffer) =>
  btoa(String.fromCharCode(...new Uint8Array(bytes)))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replaceAll("=", "");

/** Proves to the server that this is still the same browser. */
export async function renewDevice(): Promise<"ok" | "unknown" | "offline"> {
  const key = await inStore<CryptoKey | undefined>("readonly", (store) =>
    store.get(KEY_ID),
  ).catch(() => undefined);
  if (!key) return "unknown";
  try {
    const question = await fetch("/api/admin/device", { cache: "no-store" });
    if (question.status === 403) return "unknown";
    if (!question.ok) return "offline";
    const { nonce } = (await question.json()) as { nonce: string };
    const signature = await crypto.subtle.sign(
      { name: "ECDSA", hash: "SHA-256" },
      key,
      new TextEncoder().encode(nonce),
    );
    const answer = await fetch("/api/admin/device", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ nonce, signature: base64url(signature) }),
    });
    if (answer.ok) return "ok";
    return answer.status === 403 ? "unknown" : "offline";
  } catch {
    return "offline";
  }
}
