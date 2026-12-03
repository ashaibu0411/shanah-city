import { CHOIR_HERO_IMAGE_PATH } from "@/lib/choir-group-constants";
import { homeLiveSpotlightImage } from "@/lib/home-explore-tile-images";
import {
  premiumV4CommunityFeatureImage,
  premiumV4HeroMountainImage,
} from "@/lib/home-premium-v4";

/** Approved About photographs. The public site and the app share these fallbacks. */
export const aboutHeroImage = "/home/about-hero-gathering.jpg";
export const aboutStoryImage = "/home/about-worship-collage.jpg";

/** Compact Miracle Wall card artwork. Same file on the app home and the public homepage. */
export const miracleWallFlyer = "/home/miracle-wall-flyer.jpg";

export type FramedPhoto = {
  src: string;
  width: number;
  height: number;
  position: string;
};

/**
 * Photographs already approved on the church app.
 * Website sections use these files instead of a second hardcoded set.
 */
export const churchPhotos = {
  welcome: {
    src: premiumV4HeroMountainImage,
    width: 2048,
    height: 1630,
    position: "center 42%",
  },
  congregation: {
    src: "/home/home-gallery-21.jpg",
    width: 2048,
    height: 1366,
    position: "center 46%",
  },
  story: {
    src: aboutStoryImage,
    width: 1080,
    height: 1350,
    position: "center",
  },
  worship: {
    src: homeLiveSpotlightImage,
    width: 683,
    height: 1024,
    position: "center 28%",
  },
  sermons: {
    src: CHOIR_HERO_IMAGE_PATH,
    width: 1080,
    height: 1350,
    position: "center 18%",
  },
  connect: {
    src: premiumV4CommunityFeatureImage,
    width: 1024,
    height: 1024,
    position: "center 12%",
  },
  ministriesIntro: {
    src: "/home/home-gallery-22.jpg",
    width: 2048,
    height: 1366,
    position: "center 32%",
  },
} as const satisfies Record<string, FramedPhoto>;

export type MinistryPhotograph = {
  title: string;
  subtitle: string;
  body: string;
  image: string;
  width: number;
  height: number;
};

/** Ministry cards use the original photograph ratio so faces and frame lettering stay intact. */
export const ministryPhotographs: MinistryPhotograph[] = [
  {
    title: "Shanah Worship",
    subtitle: "Worship & creative ministry",
    body: "Worship, prayer, and creating space to encounter God's presence.",
    image: "/home/home-gallery-13.jpg",
    width: 1024,
    height: 813,
  },
  {
    title: "Shanah Kids & Teens",
    subtitle: "Next generation",
    body: "Helping children and teenagers develop faith, friendships, and a strong foundation.",
    image: "/home/home-gallery-18.jpg",
    width: 1080,
    height: 1350,
  },
  {
    title: "Men of Legacy",
    subtitle: "Men's ministry",
    body: "Building men of faith, responsibility, prayer, and meaningful relationships.",
    image: "/home/home-gallery-91.jpg",
    width: 741,
    height: 1024,
  },
  {
    title: "Women's Ministry",
    subtitle: "Women growing together",
    body: "Encouragement, discipleship, fellowship, and opportunities to serve.",
    image: "/home/home-gallery-93.jpg",
    width: 768,
    height: 1024,
  },
  {
    title: "Young Adults",
    subtitle: "Next-generation community",
    body: "Friendships, spiritual growth, and a place to discover purpose.",
    image: "/home/home-gallery-90.jpg",
    width: 819,
    height: 1024,
  },
  {
    title: "Prayer & Outreach",
    subtitle: "A church beyond the walls",
    body: "Standing in prayer and sharing God's love with our wider community.",
    image: "/home/home-gallery-37.jpg",
    width: 2048,
    height: 1366,
  },
];
