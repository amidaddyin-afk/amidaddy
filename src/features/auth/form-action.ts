import {
  unstable_isUnrecognizedActionError,
  unstable_rethrow,
} from "next/navigation";
import type { AuthActionState } from "./actions";

type FormAction = (
  previous: AuthActionState,
  formData: FormData,
) => Promise<AuthActionState>;

/** Keeps a failed request inside the form. Left alone, it replaces the whole
 *  page with the error screen and the customer loses what they typed. */
export function keepInForm(action: FormAction): FormAction {
  return async (previous, formData) => {
    try {
      return await action(previous, formData);
    } catch (error) {
      // Redirects travel as errors too.
      unstable_rethrow(error);
      console.error("[auth] form request failed:", error);
      return {
        // The page was open while a new version of the site went live.
        error: unstable_isUnrecognizedActionError(error)
          ? "We have just updated the site. Reload this page and try again."
          : "Something went wrong on our side. Check your connection and try again.",
      };
    }
  };
}
