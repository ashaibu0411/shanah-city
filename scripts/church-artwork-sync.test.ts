import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import sharp from "sharp";
import {
  churchPhotos,
  ministryPhotographs,
  miracleWallFlyer,
} from "../src/lib/church-section-artwork";
import {
  CROSSOVER_SERVICE_FLYER,
  GLORY_ENCOUNTER_FLYER,
  HAIL_THE_KING_FLYER,
  withDefaultEventArtwork,
} from "../src/lib/event-default-artwork";
import { FLAMED_UP_DECEMBER_2026_ARTWORK } from "../src/lib/event-artwork-frame";

const root = process.cwd();

function source(relativePath: string) {
  return readFileSync(path.join(root, relativePath), "utf8");
}

async function assertPhoto(url: string, width: number, height: number) {
  const meta = await sharp(readFileSync(path.join(root, "public", url.replace(/^\//, "")))).metadata();
  assert.equal(meta.width, width, url);
  assert.equal(meta.height, height, url);
}

async function main() {
  await assertPhoto(churchPhotos.welcome.src, churchPhotos.welcome.width, churchPhotos.welcome.height);
  await assertPhoto(churchPhotos.congregation.src, churchPhotos.congregation.width, churchPhotos.congregation.height);
  await assertPhoto(churchPhotos.story.src, churchPhotos.story.width, churchPhotos.story.height);
  await assertPhoto(churchPhotos.worship.src, churchPhotos.worship.width, churchPhotos.worship.height);
  await assertPhoto(churchPhotos.sermons.src, churchPhotos.sermons.width, churchPhotos.sermons.height);
  await assertPhoto(churchPhotos.connect.src, churchPhotos.connect.width, churchPhotos.connect.height);
  await assertPhoto(miracleWallFlyer, 1024, 576);
  for (const ministry of ministryPhotographs) {
    await assertPhoto(ministry.image, ministry.width, ministry.height);
  }

  const home = source("src/app/church-site/page.tsx");
  const ministries = source("src/app/church-site/ministries/page.tsx");
  const css = source("src/app/church-site/website.css");
  assert.match(home, /churchPhotos\.welcome/);
  assert.match(home, /miracleWallFlyer/);
  assert.doesNotMatch(home, /home-gallery-36\.jpg|home-gallery-08\.jpg|home-gallery-01\.jpg|home-gallery-12\.jpg/);
  assert.doesNotMatch(ministries, /home-gallery-0(7|17)\.jpg|home-gallery-(25|29|32)\.jpg|object-cover/);
  assert.match(ministries, /church-ministry-photo/);
  assert.match(css, /\.church-ministry-photo img \{[^}]*object-fit: contain/);
  assert.match(css, /\.church-miracle-card \{[^}]*width: min\(320px, 100%\);[^}]*aspect-ratio: 1 \/ 1/s);
  assert.match(css, /\.church-event-flyer \{[^}]*object-fit: contain/);
  assert.match(css, /aspect-ratio: 1121 \/ 1403/);

  const schedule = {
    date: "Sunday, December 6",
    time: "10:00 AM",
    location: "380 S Potomac St, Aurora, CO 80012",
  };
  const flamed = withDefaultEventArtwork({ title: "Flamed Up December", ...schedule });
  assert.equal(flamed.artworkWideUrl, FLAMED_UP_DECEMBER_2026_ARTWORK);
  assert.equal(flamed.time, schedule.time);
  assert.equal(flamed.location, schedule.location);

  const hail = withDefaultEventArtwork({ title: "Hail the King", ...schedule });
  assert.equal(hail.artworkWideUrl, HAIL_THE_KING_FLYER);
  const crossover = withDefaultEventArtwork({ title: "Crossover Service 2027", ...schedule });
  assert.equal(crossover.artworkWideUrl, CROSSOVER_SERVICE_FLYER);
  const glory = withDefaultEventArtwork({ title: "Friday Glory Encounter", ...schedule });
  assert.equal(glory.artworkWideUrl, GLORY_ENCOUNTER_FLYER);

  const custom = withDefaultEventArtwork({
    title: "Hail the King",
    ...schedule,
    artworkWideUrl: "/events/admin-upload.jpg",
  });
  assert.equal(custom.artworkWideUrl, "/events/admin-upload.jpg");
  assert.equal(custom.date, schedule.date);

  console.log("church-artwork-sync.test.ts OK");
}

main();
