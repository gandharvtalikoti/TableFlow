"use client";

import { useEffect, useState } from "react";

/** Tracks browser connectivity via navigator.onLine + online/offline events. */
export function useOnlineStatus(): boolean {
  // Assume online for SSR / first paint to avoid a flash of the offline banner.
  const [online, setOnline] = useState(true);

  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);

  return online;
}
