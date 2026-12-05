/** Captures one frame from a local video file. The file never leaves the browser until the poster is uploaded. */

export async function captureCommunityVideoPosterFile(file: File): Promise<File | null> {
  if (typeof document === "undefined") return null;
  const url = URL.createObjectURL(file);
  const video = document.createElement("video");
  video.muted = true;
  video.defaultMuted = true;
  video.playsInline = true;
  video.preload = "auto";
  video.src = url;

  try {
    await new Promise<void>((resolve, reject) => {
      const timer = window.setTimeout(() => reject(new Error("Poster timed out.")), 8000);
      video.onloadeddata = () => {
        window.clearTimeout(timer);
        resolve();
      };
      video.onerror = () => {
        window.clearTimeout(timer);
        reject(new Error("Could not read the video."));
      };
    });
    if (video.videoWidth < 2 || video.videoHeight < 2) return null;
    if (Number.isFinite(video.duration) && video.duration > 0.15) {
      await new Promise<void>((resolve) => {
        const timer = window.setTimeout(resolve, 1500);
        video.onseeked = () => {
          window.clearTimeout(timer);
          resolve();
        };
        video.currentTime = Math.min(0.12, video.duration / 2);
      });
    }
    const canvas = document.createElement("canvas");
    canvas.width = Math.min(video.videoWidth, 720);
    canvas.height = Math.round(canvas.width * (video.videoHeight / video.videoWidth));
    const context = canvas.getContext("2d");
    if (!context) return null;
    context.drawImage(video, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.82));
    if (!blob) return null;
    return new File([blob], "community-video-poster.jpg", { type: "image/jpeg" });
  } catch {
    return null;
  } finally {
    video.removeAttribute("src");
    video.load();
    URL.revokeObjectURL(url);
  }
}
