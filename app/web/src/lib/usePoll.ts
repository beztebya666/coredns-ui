import { useQuery } from "@tanstack/react-query";
import { getJSON } from "./api";
import { useSettings } from "./store";

export function usePoll<T = any>(
  path: string,
  opts?: { interval?: number; enabled?: boolean }
) {
  const refreshMs = useSettings((s) => s.refreshMs);
  const interval = opts?.interval ?? refreshMs;
  return useQuery<T>({
    queryKey: [path],
    queryFn: () => getJSON<T>(path),
    refetchInterval: interval > 0 ? interval : false,
    enabled: opts?.enabled ?? true,
    staleTime: 0,
    refetchOnWindowFocus: false,
    placeholderData: (prev) => prev,
  });
}
