import { useEffect, useState } from "react";

/** The value once it has stood still for a moment, so typing doesn't ask the server at every letter. */
export function useDebounce<T>(value: T, ms = 300) {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), ms);
    return () => clearTimeout(timer);
  }, [value, ms]);
  return settled;
}
