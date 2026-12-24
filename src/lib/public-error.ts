/**
 * The message a shopper may see for a failed request.
 *
 * Our own checks throw a plain `Error` with a sentence written for customers
 * ("This coupon has reached its usage limit."). Database and network errors
 * carry a `code` (`23505`, `ECONNRESET`, …) and a message that can name tables,
 * constraints or hosts, so they get the generic fallback instead.
 */
export function publicErrorMessage(error: unknown, fallback: string) {
  if (
    error instanceof Error &&
    error.constructor === Error &&
    !("code" in error) &&
    error.message
  )
    return error.message;
  return fallback;
}
