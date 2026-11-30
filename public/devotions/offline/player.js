const list = document.querySelector("#recordings");
const status = document.querySelector("#status");
const player = document.querySelector("#player");
const audio = player.querySelector("audio");
let objectUrl;
let current;
let positionKey;
let resumeAt = 0;
const db = indexedDB.open("shanah-devotion-downloads", 1);
db.onupgradeneeded = () => db.result.createObjectStore("recordings", { keyPath: "id" });
db.onerror = () => { status.textContent = "Offline storage is unavailable on this device."; };
db.onsuccess = () => render();

function button(text, onClick) {
  const element = document.createElement("button");
  element.type = "button";
  element.textContent = text;
  element.addEventListener("click", onClick);
  return element;
}

function render() {
  const entries = db.result.transaction("recordings").objectStore("recordings").getAll();
  entries.onsuccess = () => {
    list.replaceChildren();
    status.textContent = entries.result.length ? "" : "Download a recording from a devotion while connected.";
    for (const entry of entries.result.reverse()) {
      const item = document.createElement("li");
      const title = document.createElement("strong");
      title.textContent = entry.title;
      const date = document.createElement("small");
      date.textContent = entry.date + (entry.audioName === "AI-generated narration" ? " · AI-generated narration" : "");
      const controls = document.createElement("div");
      controls.className = "controls";
      controls.append(button("Play", () => {
        if (objectUrl) URL.revokeObjectURL(objectUrl);
        const bytes = entry.bytes instanceof Blob ? entry.bytes : new Blob([entry.bytes], { type: entry.contentType });
        objectUrl = URL.createObjectURL(bytes);
        current = entry.id;
        const revision = entry.audioUrl?.startsWith("/api/devotions/audio/recording/") ? ":" + entry.audioUrl.split("/").at(-1) : "";
        positionKey = "shanah-media-progress:devotion-" + current + revision;
        try { resumeAt = Number(localStorage.getItem(positionKey)) || 0; } catch { resumeAt = 0; }
        audio.src = objectUrl;
        if ("mediaSession" in navigator && typeof MediaMetadata === "function") {
          navigator.mediaSession.metadata = new MediaMetadata({ title: entry.title, artist: "Shanah City Devotions" });
        }
        player.hidden = false;
        player.querySelector("h2").textContent = entry.title;
        void audio.play().catch(() => { status.textContent = "This recording could not be played."; });
      }), button("Remove download", () => {
        if (current === entry.id) {
          audio.pause();
          positionKey = undefined;
          audio.removeAttribute("src");
          if (objectUrl) URL.revokeObjectURL(objectUrl);
          objectUrl = undefined;
          player.hidden = true;
        }
        const tx = db.result.transaction("recordings", "readwrite");
        tx.objectStore("recordings").delete(entry.id);
        tx.oncomplete = render;
      }));
      item.append(title, date, controls);
      list.append(item);
    }
  };
}

document.querySelector("#back").addEventListener("click", () => { audio.currentTime = Math.max(0, audio.currentTime - 15); });
document.querySelector("#forward").addEventListener("click", () => { if (Number.isFinite(audio.duration)) audio.currentTime = Math.min(audio.duration, audio.currentTime + 15); });
document.querySelector("#rate").addEventListener("change", (event) => { audio.playbackRate = Number(event.target.value); });


audio.addEventListener("loadedmetadata", () => {
  if (resumeAt > 0 && resumeAt < audio.duration) audio.currentTime = resumeAt;
});
audio.addEventListener("timeupdate", () => {
  if (positionKey && audio.currentTime > 0 && !audio.ended) {
    try { localStorage.setItem(positionKey, String(Math.floor(audio.currentTime))); } catch {}
  }
});
audio.addEventListener("ended", () => {
  if (positionKey) {
    try { localStorage.removeItem(positionKey); } catch {}
  }
});
