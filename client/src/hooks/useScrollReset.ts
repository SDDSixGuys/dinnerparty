import { useEffect } from "react";
import { useLocation, useNavigationType } from "react-router-dom";

/** New pages start at the top; back/forward keeps wherever the browser restores to. */
export function useScrollReset(): void {
  const { pathname } = useLocation();
  const navType = useNavigationType();
  useEffect(() => {
    if (navType !== "POP") window.scrollTo(0, 0);
  }, [pathname, navType]);
}
