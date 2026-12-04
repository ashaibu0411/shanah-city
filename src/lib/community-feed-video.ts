const EVENT = "shanah-community-feed-video";

export function claimCommunityFeedVideo(id: string) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(EVENT, { detail: id }));
}

export function subscribeCommunityFeedVideo(onClaim: (id: string) => void) {
  if (typeof window === "undefined") return () => undefined;
  const listener = (event: Event) => {
    const id = (event as CustomEvent<string>).detail;
    if (id) onClaim(id);
  };
  window.addEventListener(EVENT, listener);
  return () => window.removeEventListener(EVENT, listener);
}
