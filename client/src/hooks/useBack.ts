import { useCallback } from "react";
import { useLocation, useNavigate } from "react-router-dom";

/**
 * Goes back in history when the user arrived from inside the app (keeps scroll position and
 * filters), otherwise to a sensible parent, e.g. when a recipe link was opened directly.
 */
export function useBack(fallback: string): () => void {
  const navigate = useNavigate();
  const location = useLocation();
  return useCallback(() => {
    if (location.key !== "default" && window.history.length > 1) navigate(-1);
    else navigate(fallback, { replace: true });
  }, [navigate, location.key, fallback]);
}
