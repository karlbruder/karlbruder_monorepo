import { useRef, useState } from "react";

export function useOpenFetchedBlob() {
  const [opening, setOpening] = useState(false);
  const [failed, setFailed] = useState(false);
  const busy = useRef(false);

  async function open(loadBlob: () => Promise<Blob>) {
    if (busy.current) return;
    const tab = window.open("about:blank", "_blank");
    if (!tab) {
      setFailed(true);
      return;
    }
    tab.opener = null;
    busy.current = true;
    setOpening(true);
    setFailed(false);
    let objectUrl: string | undefined;
    try {
      const file = await loadBlob();
      if (tab.closed) throw new Error("blob-tab-closed");
      const url = URL.createObjectURL(file);
      objectUrl = url;
      tab.location.replace(url);
      const release = window.setInterval(() => {
        if (!tab.closed) return;
        window.clearInterval(release);
        URL.revokeObjectURL(url);
      }, 1000);
    } catch {
      if (objectUrl) URL.revokeObjectURL(objectUrl);
      tab.close();
      setFailed(true);
    } finally {
      busy.current = false;
      setOpening(false);
    }
  }

  return { opening, failed, open };
}
