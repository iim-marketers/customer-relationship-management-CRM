import { unstable_isUnrecognizedActionError, unstable_rethrow } from "next/navigation";
import { GENERIC_ERROR, NETWORK_ERROR, isNetworkError } from "@/lib/errors";

export function guardAction<S>(
  action: (prev: S, formData: FormData) => Promise<S>,
  withError: (prev: S, error: string) => S,
) {
  return async (prev: S, formData: FormData): Promise<S> => {
    try {
      return await action(prev, formData);
    } catch (e) {
      unstable_rethrow(e);
      console.error(e);
      if (unstable_isUnrecognizedActionError(e)) {
        window.location.reload();
        return withError(prev, "The app was just updated. Reloading the page…");
      }
      return withError(prev, isNetworkError(e) ? NETWORK_ERROR : GENERIC_ERROR);
    }
  };
}
