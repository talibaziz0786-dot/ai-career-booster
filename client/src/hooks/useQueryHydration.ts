import { useIsRestoring } from "@tanstack/react-query";
export function useQueryHydration() {
  const isHydrating = useIsRestoring();
  return { isHydrating, hydrationComplete: !isHydrating };
}
