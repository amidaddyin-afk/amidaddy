/**
 * Escapes text for an HTML body or a quoted attribute. Use it on every
 * customer-supplied value that goes into a hand-built HTML string (emails,
 * the receipt download): a name like `<a href="…">Verify your account</a>`
 * would otherwise render as a live link in a message sent from our domain.
 */
export function escapeHtml(value: string | number | null | undefined) {
  return String(value ?? "").replace(
    /[&<>"']/g,
    (character) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#039;",
      })[character]!,
  );
}
