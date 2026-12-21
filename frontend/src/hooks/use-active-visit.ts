import { useEffect, useRef } from "react";
import { useLocation } from "react-router-dom";

export function useActiveVisit() {
  const { key } = useLocation();
  const activeKey = useRef<string | null>(null);

  useEffect(() => {
    activeKey.current = key;
    return () => {
      activeKey.current = null;
    };
  }, [key]);

  return () => activeKey.current === key;
}
