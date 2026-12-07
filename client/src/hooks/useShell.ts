import { useOutletContext } from "react-router-dom";

export interface ShellContext {
  /** Opens the "add a recipe" sheet; new recipes go into `folderId` when given. */
  openAddRecipe: (folderId?: string) => void;
}

export function useShell(): ShellContext {
  return useOutletContext<ShellContext>();
}
