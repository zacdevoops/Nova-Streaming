/**
 * Ads are allowed in Home category video lists (native slot after each group of
 * four videos), the Library list/banner, and the Settings banner/reward entry.
 * Keep ad UI out of the Home hero, Details, YouTube player, and mini-player.
 * Never show launch, pre-roll, or mid-roll ads, and hide every slot during playback.
 */

export type AdSlotType = "banner" | "native" | "rewarded";
export type AdPlatform = "ios" | "android";

/** Enables a future ad SDK integration; no SDK is installed or active today. */
export const ADS_ENABLED = false;

/** Official Google sample ad unit IDs for development only. */
export const TEST_AD_UNIT_IDS: Record<AdSlotType, Record<AdPlatform, string>> = {
  banner: {
    ios: "ca-app-pub-3940256099942544/2934735716",
    android: "ca-app-pub-3940256099942544/6300978111"
  },
  native: {
    ios: "ca-app-pub-3940256099942544/3986624511",
    android: "ca-app-pub-3940256099942544/2247696110"
  },
  rewarded: {
    ios: "ca-app-pub-3940256099942544/1712485313",
    android: "ca-app-pub-3940256099942544/5224354917"
  }
};

export const AD_PLACEMENT_RULES = {
  homeVideoLists: { slot: "native", allowed: true, afterItems: 4, categories: ["all", "trending", "music", "podcasts", "news", "gaming", "live"] },
  homeHero: { allowed: false },
  libraryBanner: { slot: "banner", allowed: true, fixedAboveTabBar: true },
  libraryNative: { slot: "native", allowed: true, afterItems: 4 },
  settingsBanner: { slot: "banner", allowed: true, fixedAboveTabBar: true },
  settingsRewarded: { slot: "rewarded", allowed: true },
  details: { allowed: false },
  youtubePlayer: { allowed: false },
  miniPlayer: { allowed: false },
  appLaunch: { allowed: false },
  beforeOrDuringPlayback: { allowed: false }
} as const;

export function getTestAdUnitId(type: AdSlotType, platform: AdPlatform): string {
  return TEST_AD_UNIT_IDS[type][platform];
}
