import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import sharp from "sharp";
import {
  COMMUNION_SERVICE_FLYER,
  withDefaultCommunionArtwork,
} from "../src/lib/communion-artwork";

async function main() {
  const flyerPath = path.join(process.cwd(), "public/events/communion-service.jpg");
  const meta = await sharp(readFileSync(flyerPath)).metadata();
  assert.equal(meta.width, 1024);
  assert.equal(meta.height, 576);
  assert.equal(meta.format, "jpeg");

  const communion = withDefaultCommunionArtwork({
    title: "Worship Service: Communion",
    date: "1st Sunday",
    time: "10:00 AM",
    location: "380 S Potomac St Aurora CO 80012",
  });
  assert.equal(communion.artworkWideUrl, COMMUNION_SERVICE_FLYER);
  assert.equal(communion.artworkBannerUrl, COMMUNION_SERVICE_FLYER);
  assert.equal(communion.artworkSquareUrl, COMMUNION_SERVICE_FLYER);
  assert.equal(communion.time, "10:00 AM");
  assert.equal(communion.location, "380 S Potomac St Aurora CO 80012");

  const custom = withDefaultCommunionArtwork({
    title: "Communion Service",
    artworkWideUrl: "/events/custom-communion.jpg",
  });
  assert.equal(custom.artworkWideUrl, "/events/custom-communion.jpg");
  assert.equal(custom.artworkSquareUrl, undefined);

  const hail = withDefaultCommunionArtwork({
    title: "Hail the King: Thy Kingdom Come",
    artworkWideUrl: "/events/hail-the-king-2026.jpg",
  });
  assert.equal(hail.artworkWideUrl, "/events/hail-the-king-2026.jpg");

  const other = withDefaultCommunionArtwork({ title: "YA: Flamed Up" });
  assert.equal(other.artworkWideUrl, undefined);

  console.log("communion-artwork.test.ts OK");
}

main();
