import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { COMMUNION_SERVICE_FLYER } from "../src/lib/communion-artwork";
import {
  GLORY_ENCOUNTER_FLYER,
  withDefaultEventArtwork,
} from "../src/lib/event-default-artwork";

async function main() {
  const flyerPath = path.join(process.cwd(), "public/events/glory-encounter.jpg");
  const meta = await sharp(readFileSync(flyerPath)).metadata();
  assert.equal(meta.width, 1024);
  assert.equal(meta.height, 576);
  assert.equal(meta.format, "jpeg");

  const service = withDefaultEventArtwork({
    title: "Glory Encounter",
    date: "Christmas Week",
    time: "7:00 PM",
    location: "380 S Potomac St Aurora CO 80012",
  });
  assert.equal(service.artworkWideUrl, GLORY_ENCOUNTER_FLYER);
  assert.equal(service.artworkBannerUrl, GLORY_ENCOUNTER_FLYER);
  assert.equal(service.artworkSquareUrl, GLORY_ENCOUNTER_FLYER);
  assert.equal(service.time, "7:00 PM");
  assert.equal(service.location, "380 S Potomac St Aurora CO 80012");

  const special = withDefaultEventArtwork({
    title: "Glory Encounter - Aps ZAQ",
    artworkWideUrl: "/events/custom-glory.jpg",
  });
  assert.equal(special.artworkWideUrl, "/events/custom-glory.jpg");

  const communion = withDefaultEventArtwork({ title: "Worship Service: Communion" });
  assert.equal(communion.artworkWideUrl, COMMUNION_SERVICE_FLYER);

  const hail = withDefaultEventArtwork({
    title: "Hail the King: Thy Kingdom Come",
    artworkWideUrl: "/events/hail-the-king-2026.jpg",
  });
  assert.equal(hail.artworkWideUrl, "/events/hail-the-king-2026.jpg");

  console.log("glory-encounter-artwork.test.ts OK");
}

main();
