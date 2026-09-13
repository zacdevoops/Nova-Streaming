import { StatusBar } from "expo-status-bar";
import { BlurView } from "expo-blur";
import { LinearGradient } from "expo-linear-gradient";
import { Ionicons } from "@expo/vector-icons";
import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Image,
  ImageBackground,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View
} from "react-native";
import { SafeAreaProvider, SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { CategoryPill } from "./src/components/CategoryPill";
import { HeroMediaCard } from "./src/components/HeroMediaCard";
import { IconButton } from "./src/components/IconButton";
import { MediaRow } from "./src/components/MediaRow";
import { MiniPlayerBar } from "./src/components/MiniPlayerBar";
import { Audio, AVPlaybackStatus, ResizeMode, Video as ExpoVideo } from "expo-av";
import { fetchSuggestions, fetchTrending, fetchVideoDetails, getAudioPlayback, getPlayback, getStreamProxyUrl, NovaApiItem, NovaCategory, NovaDownloadFormat, searchVideos } from "./src/services/novaApi";
import { theme } from "./src/theme";

type TabKey = "home" | "library" | "downloads" | "settings";
type Screen = "tabs" | "search" | "details" | "videoPlayer" | "audioPlayer";
type PlaybackMode = "none" | "video" | "audio";
type Format = "Video - 1080p (MP4)" | "Video - 720p (MP4)" | "Audio - MP3 (320kbps)";

type Video = {
  id: string;
  title: string;
  channel: string;
  views: string;
  age: string;
  duration: string;
  hero: string;
  thumb: string;
  avatar: string;
  live?: boolean;
  description: string;
  category?: NovaCategory;
  source?: "mock" | "yt-dlp";
  url?: string;
  formats?: NovaDownloadFormat[];
  streamUrl?: string;
  playbackKind?: "video" | "audio";
  streamHeaders?: Record<string, string>;
};

type Download = {
  id: string;
  video: Video;
  format: Format;
  size: string;
  progress: number;
  speed: string;
  status: "active" | "paused" | "completed" | "failed";
};

const videos: Video[] = [
  {
    id: "weeknd",
    title: "The Weeknd - Blinding Lights",
    channel: "The Weeknd",
    views: "128M views",
    age: "2 days ago",
    duration: "3:22",
    hero: "https://images.unsplash.com/photo-1500530855697-b586d89ba3ee?q=80&w=1400&auto=format&fit=crop",
    thumb: "https://images.unsplash.com/photo-1500530855697-b586d89ba3ee?q=80&w=700&auto=format&fit=crop",
    avatar: "https://images.unsplash.com/photo-1492447166138-50c3889fccb1?q=80&w=200&auto=format&fit=crop",
    description: "A cinematic night-drive visual with neon skies and a high-energy synth pulse.",
    category: "music",
    source: "mock",
    url: "https://www.youtube.com/watch?v=fHI8X4OXluQ"
  },
  {
    id: "chill",
    title: "Chill Vibes Mix - lofi hip hop music",
    channel: "Dreamy Vibes",
    views: "8.4M views",
    age: "2 months ago",
    duration: "1:00:00",
    hero: "https://images.unsplash.com/photo-1507525428034-b723cf961d3e?q=80&w=1400&auto=format&fit=crop",
    thumb: "https://images.unsplash.com/photo-1507525428034-b723cf961d3e?q=80&w=700&auto=format&fit=crop",
    avatar: "https://images.unsplash.com/photo-1527980965255-d3b416303d12?q=80&w=200&auto=format&fit=crop",
    description: "A warm study and focus playlist with mellow beats and soft sunset visuals.",
    category: "music",
    source: "mock",
    url: "https://www.youtube.com/results?search_query=lofi+hip+hop+music"
  },
  {
    id: "radio",
    title: "lofi hip hop radio - beats to relax/study to",
    channel: "ChillCow",
    views: "34M views",
    age: "Live",
    duration: "3:00:01",
    live: true,
    hero: "https://images.unsplash.com/photo-1519681393784-d120267933ba?q=80&w=1400&auto=format&fit=crop",
    thumb: "https://images.unsplash.com/photo-1519681393784-d120267933ba?q=80&w=700&auto=format&fit=crop",
    avatar: "https://images.unsplash.com/photo-1544005313-94ddf0286df2?q=80&w=200&auto=format&fit=crop",
    description: "A continuous lofi stream built for deep focus, coding, and calm evenings.",
    category: "live",
    source: "mock",
    url: "https://www.youtube.com/results?search_query=lofi+hip+hop+radio+live"
  },
  {
    id: "imagine",
    title: "Imagine Dragons - Believer",
    channel: "Imagine Dragons",
    views: "2.4M views",
    age: "1 week ago",
    duration: "3:24",
    hero: "https://images.unsplash.com/photo-1516450360452-9312f5e86fc7?q=80&w=1400&auto=format&fit=crop",
    thumb: "https://images.unsplash.com/photo-1516450360452-9312f5e86fc7?q=80&w=700&auto=format&fit=crop",
    avatar: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?q=80&w=200&auto=format&fit=crop",
    description: "A punchy performance clip with crisp contrast and big-stage energy.",
    category: "music",
    source: "mock",
    url: "https://www.youtube.com/results?search_query=Imagine+Dragons+Believer"
  },
  {
    id: "tutorial",
    title: "Modern React Native tutorial",
    channel: "Code Atlas",
    views: "612K views",
    age: "5 days ago",
    duration: "42:18",
    hero: "https://images.unsplash.com/photo-1498050108023-c5249f4df085?q=80&w=1400&auto=format&fit=crop",
    thumb: "https://images.unsplash.com/photo-1498050108023-c5249f4df085?q=80&w=700&auto=format&fit=crop",
    avatar: "https://images.unsplash.com/photo-1500648767791-00dcc994a43e?q=80&w=200&auto=format&fit=crop",
    description: "A practical build session covering navigation, animations, and local-first data.",
    category: "trending",
    source: "mock",
    url: "https://www.youtube.com/results?search_query=React+Native+tutorial"
  }
];

const homeCategories: Array<{ key: NovaCategory; label: string }> = [
  { key: "all", label: "All" },
  { key: "trending", label: "Trending" },
  { key: "music", label: "Music" },
  { key: "podcasts", label: "Podcasts" },
  { key: "news", label: "News" },
  { key: "gaming", label: "Gaming" },
  { key: "live", label: "Live" }
];

const recentSearches = ["lofi music", "chill beats", "gaming music", "javascript tutorial", "travel vlog"];
const suggestions = ["lofi hip hop", "lofi chill", "lofi beats", "lofi live"];

const initialDownloads: Download[] = [
  { id: "d1", video: videos[0], format: "Video - 1080p (MP4)", size: "1.2 GB", progress: 74, speed: "18.6 MB/s", status: "active" },
  { id: "d2", video: videos[1], format: "Audio - MP3 (320kbps)", size: "12.6 MB", progress: 42, speed: "3.2 MB/s", status: "active" },
  { id: "d3", video: videos[3], format: "Audio - MP3 (320kbps)", size: "8.4 MB", progress: 100, speed: "Completed", status: "completed" }
];

const PLAYBACK_FAIL_TEXT = "This video could not be played. Try another result.";
const AUDIO_FAIL_TEXT = "Audio playback is not available for this video.";
const PLAYER_STALL_MS = 8000;
const PROXY_STALL_MS = 14000;

function logPlayer(event: string, extra?: Record<string, unknown>) {
  if (extra) console.log(`[NOVA][player] ${event}`, extra);
  else console.log(`[NOVA][player] ${event}`);
}

function useInlineStream(video: Video) {
  const [useProxy, setUseProxy] = useState(false);
  const [streamError, setStreamError] = useState<string | null>(null);
  const [buffering, setBuffering] = useState(false);
  const sourceKindRef = useRef<"direct" | "proxy" | "failed">("direct");
  const playedRef = useRef(false);
  const stallRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearStall = () => {
    if (stallRef.current) {
      clearTimeout(stallRef.current);
      stallRef.current = null;
    }
  };

  const armStall = (proxy: boolean) => {
    clearStall();
    const kind = proxy ? "proxy" : "direct";
    stallRef.current = setTimeout(() => {
      if (playedRef.current) return;
      failCurrent(kind, proxy ? "proxy stall" : "direct stall");
    }, proxy ? PROXY_STALL_MS : PLAYER_STALL_MS);
  };

  const failCurrent = (source: "direct" | "proxy", reason: string, error?: string) => {
    if (source !== sourceKindRef.current) {
      logPlayer("ignore stale player error", { id: video.id, source, active: sourceKindRef.current, reason });
      return;
    }
    if (source === "direct") {
      logPlayer("direct stream failed", { id: video.id, reason, error });
      const proxyUrl = getStreamProxyUrl(video.id);
      logPlayer("proxy fallback starts", { id: video.id, uri: proxyUrl });
      sourceKindRef.current = "proxy";
      playedRef.current = false;
      setUseProxy(true);
      setBuffering(true);
      armStall(true);
      return;
    }
    logPlayer("proxy fallback failed", { id: video.id, reason, error });
    sourceKindRef.current = "failed";
    clearStall();
    setStreamError(PLAYBACK_FAIL_TEXT);
    setBuffering(false);
  };

  useEffect(() => {
    sourceKindRef.current = "direct";
    playedRef.current = false;
    setUseProxy(false);
    setStreamError(null);
    setBuffering(Boolean(video.streamUrl && video.playbackKind === "video"));
    clearStall();
    if (video.streamUrl && video.playbackKind === "video") {
      logPlayer("direct stream starts", {
        id: video.id,
        uri: video.streamUrl,
        hasHeaders: Boolean(video.streamHeaders && Object.keys(video.streamHeaders).length)
      });
      armStall(false);
    }
    return () => clearStall();
  }, [video.id, video.streamUrl, video.playbackKind]);

  const sourceKind = useProxy ? "proxy" : "direct";
  const source = useProxy
    ? { uri: getStreamProxyUrl(video.id) }
    : { uri: video.streamUrl as string, headers: video.streamHeaders };

  const onError = (error?: unknown) => {
    const message = typeof error === "string"
      ? error
      : error instanceof Error
        ? error.message
        : error
          ? JSON.stringify(error)
          : "expo-av onError";
    logPlayer(sourceKind === "proxy" ? "expo-av error on proxy" : "expo-av error on direct", { id: video.id, error: message });
    failCurrent(sourceKind, "expo-av", message);
  };

  const onStatus = (status: AVPlaybackStatus) => {
    if (!status.isLoaded) {
      setBuffering(true);
      if (status.error) {
        logPlayer("player status error", { id: video.id, error: status.error, source: sourceKind });
        failCurrent(sourceKind, "status.error", status.error);
      }
      return { playing: false, buffering: true };
    }
    const isBuffering = Boolean(status.isBuffering) || !status.isPlaying;
    setBuffering(isBuffering);
    if (status.isPlaying && !playedRef.current) {
      playedRef.current = true;
      clearStall();
      logPlayer(sourceKind === "proxy" ? "proxy playback playing" : "direct playback playing", { id: video.id });
    }
    return { playing: Boolean(status.isPlaying), buffering: isBuffering };
  };

  return { source, useProxy, streamError, buffering, onError, onStatus };
}

const MOCK_DOWNLOAD_FORMATS: NovaDownloadFormat[] = [
  { formatId: "mock-4k", type: "video", quality: "4K", qualityLabel: "4K", ext: "mp4", filesizeLabel: "2.4 GB", hasVideo: true, hasAudio: true },
  { formatId: "mock-1440", type: "video", quality: "1440p", qualityLabel: "1440p", ext: "mp4", filesizeLabel: "1.8 GB", hasVideo: true, hasAudio: false, requiresMerge: true },
  { formatId: "mock-1080", type: "video", quality: "1080p", qualityLabel: "1080p", ext: "mp4", filesizeLabel: "1.2 GB", hasVideo: true, hasAudio: false, requiresMerge: true },
  { formatId: "mock-720", type: "video", quality: "720p", qualityLabel: "720p", ext: "mp4", filesizeLabel: "856 MB", hasVideo: true, hasAudio: false, requiresMerge: true },
  { formatId: "mock-480", type: "video", quality: "480p", qualityLabel: "480p", ext: "mp4", filesizeLabel: "420 MB", hasVideo: true, hasAudio: true },
  { formatId: "mock-360", type: "video", quality: "360p", qualityLabel: "360p", ext: "mp4", filesizeLabel: "180 MB", hasVideo: true, hasAudio: true },
  { formatId: "mock-m4a", type: "audio", quality: "M4A", qualityLabel: "M4A", ext: "m4a", filesizeLabel: "11.2 MB", hasAudio: true, hasVideo: false },
  { formatId: "mock-mp3", type: "audio", quality: "MP3", qualityLabel: "MP3", ext: "mp3", filesizeLabel: "12.6 MB", hasAudio: true, hasVideo: false }
];

const DOWNLOAD_QUALITY_ORDER: Array<NovaDownloadFormat["quality"]> = ["4K", "1440p", "1080p", "720p", "480p", "360p", "M4A", "MP3"];

function downloadFormatsFor(video: Video) {
  const source = video.formats?.length ? video.formats : MOCK_DOWNLOAD_FORMATS;
  return [...source].sort((left, right) => {
    const leftKey = left.qualityLabel || left.quality;
    const rightKey = right.qualityLabel || right.quality;
    const leftIndex = DOWNLOAD_QUALITY_ORDER.indexOf(leftKey);
    const rightIndex = DOWNLOAD_QUALITY_ORDER.indexOf(rightKey);
    return (leftIndex < 0 ? 99 : leftIndex) - (rightIndex < 0 ? 99 : rightIndex);
  });
}

function downloadRowTitle(format: NovaDownloadFormat) {
  const label = format.qualityLabel || format.quality;
  return format.type === "audio" ? `Audio • ${label}` : `Video • ${label}`;
}

function downloadRowMeta(format: NovaDownloadFormat) {
  const ext = format.ext.toUpperCase();
  if (format.type === "audio") return format.filesizeLabel || ext;
  if (format.requiresMerge) return `${ext} • requires audio merge`;
  return ext;
}

const HOME_REGION = (process.env.EXPO_PUBLIC_NOVA_REGION || process.env.NOVA_REGION || "MA").toUpperCase();

const regionNames: Record<string, string> = {
  MA: "Morocco",
  FR: "France",
  US: "United States",
  GB: "United Kingdom",
  ES: "Spain",
  DE: "Germany"
};

const categoryLabel: Record<NovaCategory, string> = {
  all: "Discover",
  trending: "Trending",
  music: "Music",
  podcasts: "Podcasts",
  news: "News",
  gaming: "Gaming",
  live: "Live"
};

function regionDisplayName(region = HOME_REGION) {
  return regionNames[region] || region;
}

function homeRegionSubtitle(category: NovaCategory, region = HOME_REGION) {
  return `${categoryLabel[category]} in ${regionDisplayName(region)}`;
}

function apiItemToVideo(item: NovaApiItem): Video {
  const thumbnail = item.thumbnail || item.thumbnails?.[0] || videos[0].thumb;
  return {
    id: item.id,
    title: item.title,
    channel: item.channel,
    views: item.views || "YouTube",
    age: item.category === "live" ? "Live" : "",
    duration: item.duration || "Live",
    hero: thumbnail,
    thumb: thumbnail,
    avatar: thumbnail,
    live: item.category === "live",
    description: item.description || "Metadata loaded from the local media backend.",
    category: item.category,
    source: item.source,
    url: item.url,
    formats: item.formats
  };
}

function publicMeta(...parts: Array<string | undefined>) {
  return parts
    .map((part) => String(part || "").trim())
    .filter((part) => part && !/yt-?dlp/i.test(part))
    .join(" · ");
}

function fallbackVideosFor(category: NovaCategory) {
  if (category === "all" || category === "trending") return videos;
  const matches = videos.filter((video) => video.category === category);
  return matches.length ? matches : videos;
}

export default function App() {
  const [activeTab, setActiveTab] = useState<TabKey>("home");
  const [screen, setScreen] = useState<Screen>("tabs");
  const [selectedVideo, setSelectedVideo] = useState<Video>(videos[1]);
  const [query, setQuery] = useState("lofi music");
  const [downloads, setDownloads] = useState(initialDownloads);
  const [favorites, setFavorites] = useState<string[]>(["chill"]);
  const [history, setHistory] = useState<string[]>(["weeknd", "chill", "tutorial"]);
  const [recentTerms, setRecentTerms] = useState(recentSearches);
  const [miniPlayerTrack, setMiniPlayerTrack] = useState<Video | null>(null);
  const [playbackMode, setPlaybackMode] = useState<PlaybackMode>("none");
  const [audioProgress, setAudioProgress] = useState(0);
  const [audioPositionMillis, setAudioPositionMillis] = useState(0);
  const [audioDurationMillis, setAudioDurationMillis] = useState(0);
  const playbackModeRef = useRef<PlaybackMode>("none");
  const videoRequestRef = useRef(0);
  const audioRequestRef = useRef(0);
  const [showActions, setShowActions] = useState(false);
  const [homeCategory, setHomeCategory] = useState<NovaCategory>("music");
  const [homeItems, setHomeItems] = useState<Video[]>(fallbackVideosFor("music"));
  const [homeLoading, setHomeLoading] = useState(false);
  const [homeOffline, setHomeOffline] = useState(false);
  const [searchItems, setSearchItems] = useState<Video[]>([]);
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchOffline, setSearchOffline] = useState(false);
  const [detailsLoading, setDetailsLoading] = useState(false);
  const [playbackResolving, setPlaybackResolving] = useState(false);
  const [playbackError, setPlaybackError] = useState<string | null>(null);
  const [upNext, setUpNext] = useState<Video[]>([]);
  const [upNextLoading, setUpNextLoading] = useState(false);
  const [upNextLoadingMore, setUpNextLoadingMore] = useState(false);
  const [upNextHasMore, setUpNextHasMore] = useState(true);
  const [upNextOffset, setUpNextOffset] = useState(0);
  const upNextRequest = useRef(false);
  const [audioError, setAudioError] = useState<string | null>(null);
  const [miniAudioPlaying, setMiniAudioPlaying] = useState(false);
  const soundRef = useRef<Audio.Sound | null>(null);
  const inlineVideoRef = useRef<ExpoVideo | null>(null);
  playbackModeRef.current = playbackMode;

  useEffect(() => {
    return () => {
      soundRef.current?.unloadAsync().catch(() => undefined);
    };
  }, []);

  useEffect(() => {
    const timer = setInterval(() => {
      setDownloads((items) =>
        items.map((item) => {
          if (item.status !== "active") return item;
          const nextProgress = Math.min(100, item.progress + Math.ceil(Math.random() * 4));
          return {
            ...item,
            progress: nextProgress,
            speed: nextProgress >= 100 ? "Completed" : item.speed,
            status: nextProgress >= 100 ? "completed" : "active"
          };
        })
      );
    }, 1600);

    return () => clearInterval(timer);
  }, []);

  const fallbackResults = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (!term) return videos;
    return videos.filter((video) => {
      const haystack = `${video.title} ${video.channel} ${video.description}`.toLowerCase();
      return term.split(/\s+/).some((word) => haystack.includes(word)) || term.includes("lofi");
    });
  }, [query]);

  useEffect(() => {
    let cancelled = false;

    setHomeLoading(true);
    setHomeOffline(false);
    fetchTrending(homeCategory, HOME_REGION)
      .then((items) => {
        if (cancelled) return;
        const mapped = items.map(apiItemToVideo).filter((item) => item.thumb);
        setHomeItems(mapped.length ? mapped : fallbackVideosFor(homeCategory));
        setHomeOffline(mapped.length === 0);
      })
      .catch(() => {
        if (cancelled) return;
        setHomeItems(fallbackVideosFor(homeCategory));
        setHomeOffline(true);
      })
      .finally(() => {
        if (!cancelled) setHomeLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [homeCategory]);

  useEffect(() => {
    if (screen !== "search") return;
    const clean = query.trim();
    if (clean.length < 2) {
      setSearchItems([]);
      setSearchOffline(false);
      return;
    }

    let cancelled = false;
    setSearchLoading(true);
    setSearchOffline(false);
    const timer = setTimeout(() => {
      searchVideos(clean)
        .then((items) => {
          if (cancelled) return;
          const mapped = items.map(apiItemToVideo).filter((item) => item.thumb);
          setSearchItems(mapped);
          setSearchOffline(false);
        })
        .catch(() => {
          if (cancelled) return;
          setSearchItems([]);
          setSearchOffline(true);
        })
        .finally(() => {
          if (!cancelled) setSearchLoading(false);
        });
    }, 450);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query, screen]);

  useEffect(() => {
    if (screen !== "details") return;
    let cancelled = false;
    upNextRequest.current = true;
    setUpNext([]);
    setUpNextOffset(0);
    setUpNextHasMore(true);
    setUpNextLoading(true);
    setUpNextLoadingMore(false);
    fetchSuggestions({
      id: selectedVideo.id,
      channel: selectedVideo.channel,
      category: selectedVideo.category || "trending",
      region: HOME_REGION,
      limit: 10,
      offset: 0
    })
      .then((result) => {
        if (cancelled) return;
        const mapped = result.items.map(apiItemToVideo).filter((item) => item.id !== selectedVideo.id && item.thumb);
        setUpNext(mapped.length ? mapped : fallbackVideosFor(selectedVideo.category || "trending").filter((item) => item.id !== selectedVideo.id));
        setUpNextOffset(result.items.length);
        setUpNextHasMore(mapped.length ? result.hasMore : false);
      })
      .catch(() => {
        if (cancelled) return;
        setUpNext(fallbackVideosFor(selectedVideo.category || "trending").filter((item) => item.id !== selectedVideo.id));
        setUpNextHasMore(false);
      })
      .finally(() => {
        upNextRequest.current = false;
        if (!cancelled) setUpNextLoading(false);
      });

    return () => {
      cancelled = true;
      upNextRequest.current = false;
    };
  }, [screen, selectedVideo.id, selectedVideo.channel, selectedVideo.category]);

  const loadMoreSuggestions = () => {
    if (screen !== "details" || upNextLoading || upNextLoadingMore || !upNextHasMore || upNextRequest.current) return;
    upNextRequest.current = true;
    setUpNextLoadingMore(true);
    fetchSuggestions({
      id: selectedVideo.id,
      channel: selectedVideo.channel,
      category: selectedVideo.category || "trending",
      region: HOME_REGION,
      limit: 10,
      offset: upNextOffset
    })
      .then((result) => {
        const incoming = result.items.map(apiItemToVideo).filter((item) => item.id !== selectedVideo.id && item.thumb);
        setUpNextOffset((current) => current + result.items.length);
        setUpNext((current) => {
          const seen = new Set(current.map((item) => item.id));
          const extra = incoming.filter((item) => !seen.has(item.id));
          return extra.length ? [...current, ...extra] : current;
        });
        setUpNextHasMore(result.items.length > 0 && result.hasMore);
      })
      .catch(() => setUpNextHasMore(false))
      .finally(() => {
        upNextRequest.current = false;
        setUpNextLoadingMore(false);
      });
  };

  const commitSearch = (term = query) => {
    const clean = term.trim();
    if (!clean) return;
    setQuery(clean);
    setRecentTerms((items) => [clean, ...items.filter((item) => item.toLowerCase() !== clean.toLowerCase())].slice(0, 6));
  };

  const playbackLookupId = (video: Video) => (
    video.source === "yt-dlp" ? video.id : video.url?.includes("watch?v=") ? video.url : ""
  );

  const setPlaybackModeNow = (mode: PlaybackMode) => {
    playbackModeRef.current = mode;
    setPlaybackMode(mode);
  };

  const resetAudioProgress = () => {
    setAudioProgress(0);
    setAudioPositionMillis(0);
    setAudioDurationMillis(0);
  };

  const applyAudioStatus = (status: AVPlaybackStatus) => {
    if (playbackModeRef.current !== "audio") return;
    if (!status.isLoaded) {
      setMiniAudioPlaying(false);
      return;
    }
    const duration = status.durationMillis || 0;
    const position = status.positionMillis || 0;
    setAudioPositionMillis(position);
    setAudioDurationMillis(duration);
    if (status.didJustFinish) {
      setAudioProgress(1);
      setMiniAudioPlaying(false);
      return;
    }
    setMiniAudioPlaying(Boolean(status.isPlaying));
    setAudioProgress(duration > 0 ? Math.min(1, Math.max(0, position / duration)) : 0);
  };

  const stopVideoSession = () => {
    inlineVideoRef.current?.pauseAsync().catch(() => undefined);
    inlineVideoRef.current?.unloadAsync().catch(() => undefined);
    setPlaybackResolving(false);
    setPlaybackError(null);
    setSelectedVideo((current) => ({
      ...current,
      streamUrl: undefined,
      streamHeaders: undefined,
      playbackKind: undefined
    }));
  };

  const unloadAudio = () => {
    soundRef.current?.setOnPlaybackStatusUpdate(null);
    soundRef.current?.stopAsync().catch(() => undefined);
    soundRef.current?.unloadAsync().catch(() => undefined);
    soundRef.current = null;
    setMiniAudioPlaying(false);
    resetAudioProgress();
  };

  const hideMiniPlayer = () => {
    unloadAudio();
    setMiniPlayerTrack(null);
  };

  const leaveDetails = () => {
    if (playbackModeRef.current === "video") {
      videoRequestRef.current += 1;
      stopVideoSession();
      setPlaybackModeNow("none");
    }
    setScreen("tabs");
  };

  const openDetails = (video: Video) => {
    videoRequestRef.current += 1;
    audioRequestRef.current += 1;
    setPlaybackModeNow("none");
    hideMiniPlayer();
    setPlaybackResolving(false);
    setPlaybackError(null);
    setSelectedVideo({
      ...video,
      streamUrl: undefined,
      streamHeaders: undefined,
      playbackKind: undefined
    });
    setAudioError(null);
    setHistory((items) => [video.id, ...items.filter((id) => id !== video.id)].slice(0, 12));
    setScreen("details");
    const lookupId = video.source === "yt-dlp" ? video.id : video.url?.includes("watch?v=") ? video.url : "";
    if (!lookupId) {
      setDetailsLoading(false);
      return;
    }
    setDetailsLoading(true);

    fetchVideoDetails(lookupId)
      .then((item) => {
        setSelectedVideo((current) => (
          current.id === video.id
            ? {
              ...current,
              ...apiItemToVideo(item),
              category: current.category || item.category,
              streamUrl: current.streamUrl,
              streamHeaders: current.streamHeaders,
              playbackKind: current.playbackKind
            }
            : current
        ));
      })
      .catch(() => {
        setSelectedVideo((current) => current);
      })
      .finally(() => setDetailsLoading(false));
  };

  const playVideo = (video = selectedVideo) => {
    openDetails(video);
    startPlayback(video);
  };

  const startPlayback = (video = selectedVideo) => {
    const lookupId = playbackLookupId(video);
    if (!lookupId) {
      setPlaybackError(null);
      return;
    }

    hideMiniPlayer();
    setPlaybackModeNow("video");
    const requestId = ++videoRequestRef.current;
    audioRequestRef.current += 1;
    setPlaybackResolving(true);
    setPlaybackError(null);
    setAudioError(null);
    Audio.setAudioModeAsync({ playsInSilentModeIOS: true, staysActiveInBackground: false }).catch(() => undefined);
    logPlayer("resolve playback", { id: lookupId });
    getPlayback(lookupId)
      .then((playback) => {
        if (playbackModeRef.current !== "video" || requestId !== videoRequestRef.current) return;
        if (playback.streamType === "audio") {
          logPlayer("video resolve returned audio-only", { id: playback.id || video.id });
          setPlaybackError(PLAYBACK_FAIL_TEXT);
          setSelectedVideo({
            ...video,
            id: playback.id || video.id,
            title: playback.title || video.title,
            channel: playback.channel || video.channel,
            thumb: playback.thumbnail || video.thumb,
            hero: playback.thumbnail || video.hero,
            avatar: playback.thumbnail || video.avatar,
            duration: playback.duration || video.duration,
            url: playback.sourceUrl || playback.url || video.url,
            source: "yt-dlp",
            formats: playback.formats?.length ? playback.formats : video.formats
          });
          return;
        }
        const next: Video = {
          ...video,
          id: playback.id || video.id,
          title: playback.title || video.title,
          channel: playback.channel || video.channel,
          thumb: playback.thumbnail || video.thumb,
          hero: playback.thumbnail || video.hero,
          avatar: playback.thumbnail || video.avatar,
          duration: playback.duration || video.duration,
          url: playback.sourceUrl || playback.url || video.url,
          source: "yt-dlp",
          streamUrl: playback.streamUrl,
          playbackKind: "video",
          streamHeaders: playback.headers,
          formats: playback.formats?.length ? playback.formats : video.formats
        };
        logPlayer("playback resolved", { id: next.id, streamType: "video", hasHeaders: Boolean(next.streamHeaders) });
        setSelectedVideo(next);
      })
      .catch((error) => {
        if (playbackModeRef.current !== "video" || requestId !== videoRequestRef.current) return;
        logPlayer("playback resolve failed", { id: lookupId, error: String(error?.message || error) });
        setPlaybackError(PLAYBACK_FAIL_TEXT);
      })
      .finally(() => {
        if (playbackModeRef.current === "video" && requestId === videoRequestRef.current) setPlaybackResolving(false);
      });
  };

  const toggleMiniAudio = () => {
    const sound = soundRef.current;
    if (!sound || playbackModeRef.current !== "audio") return;
    sound.getStatusAsync().then((status) => {
      if (!status.isLoaded) return;
      if (status.isPlaying) {
        sound.pauseAsync();
        return;
      }
      const finished = status.didJustFinish || (
        Boolean(status.durationMillis) &&
        status.positionMillis >= (status.durationMillis || 0) - 200
      );
      if (finished) {
        sound.setPositionAsync(0).then(() => sound.playAsync()).catch(() => undefined);
        return;
      }
      sound.playAsync();
    }).catch(() => undefined);
  };

  const playAudio = (video = selectedVideo) => {
    setPlaybackModeNow("audio");
    const requestId = ++audioRequestRef.current;
    videoRequestRef.current += 1;
    stopVideoSession();
    unloadAudio();
    setAudioError(null);
    setMiniPlayerTrack(video);

    const lookupId = playbackLookupId(video);
    if (!lookupId) {
      hideMiniPlayer();
      setPlaybackModeNow("none");
      setAudioError(AUDIO_FAIL_TEXT);
      return;
    }

    Audio.setAudioModeAsync({ playsInSilentModeIOS: true, staysActiveInBackground: false }).catch(() => undefined);
    getAudioPlayback(lookupId)
      .catch(() => {
        if (!video.streamUrl) throw new Error(AUDIO_FAIL_TEXT);
        return {
          id: video.id,
          title: video.title,
          channel: video.channel,
          thumbnail: video.thumb,
          duration: video.duration,
          streamUrl: video.streamUrl,
          streamType: "audio" as const,
          headers: video.streamHeaders,
          sourceUrl: video.url,
          formats: video.formats
        };
      })
      .then(async (playback) => {
        if (playbackModeRef.current !== "audio" || requestId !== audioRequestRef.current) return;
        const next: Video = {
          ...video,
          id: playback.id || video.id,
          title: playback.title || video.title,
          channel: playback.channel || video.channel,
          thumb: playback.thumbnail || video.thumb,
          hero: playback.thumbnail || video.hero,
          avatar: playback.thumbnail || video.avatar,
          duration: playback.duration || video.duration,
          url: playback.sourceUrl || video.url,
          source: "yt-dlp",
          formats: playback.formats?.length ? playback.formats : video.formats
        };
        const play = (uri: string, headers?: Record<string, string>) =>
          Audio.Sound.createAsync(
            { uri, headers },
            { shouldPlay: true, progressUpdateIntervalMillis: 250 },
            applyAudioStatus
          );
        unloadAudio();
        if (playbackModeRef.current !== "audio" || requestId !== audioRequestRef.current) return;
        const { sound } = await play(playback.streamUrl, playback.headers).catch(() => play(getStreamProxyUrl(next.id, { mode: "audio" })));
        if (playbackModeRef.current !== "audio" || requestId !== audioRequestRef.current) {
          sound.unloadAsync().catch(() => undefined);
          return;
        }
        soundRef.current = sound;
        sound.setOnPlaybackStatusUpdate(applyAudioStatus);
        setMiniPlayerTrack(next);
        setMiniAudioPlaying(true);
      })
      .catch(() => {
        if (playbackModeRef.current !== "audio" || requestId !== audioRequestRef.current) return;
        hideMiniPlayer();
        setPlaybackModeNow("none");
        setAudioError(AUDIO_FAIL_TEXT);
      });
  };

  const addDownload = (format: Format, video = selectedVideo) => {
    const exists = downloads.some((item) => item.video.id === video.id && item.format === format);
    if (!exists) {
      setDownloads((items) => [
        {
          id: `${video.id}-${format}`,
          video,
          format,
          size: format.includes("1080") ? "1.2 GB" : format.includes("720") ? "856 MB" : "320 MB",
          progress: format.includes("MP3") ? 18 : 6,
          speed: format.includes("MP3") ? "2.4 MB/s" : "9.8 MB/s",
          status: "active"
        },
        ...items
      ]);
    }
    setActiveTab("downloads");
    setScreen("tabs");
  };

  const toggleFavorite = (video = selectedVideo) => {
    setFavorites((items) => (items.includes(video.id) ? items.filter((id) => id !== video.id) : [video.id, ...items]));
  };

  const miniAudioProgress = audioDurationMillis > 0
    ? Math.min(1, Math.max(0, audioPositionMillis / audioDurationMillis))
    : audioProgress;
  const visibleMiniPlayer = playbackMode === "audio" ? miniPlayerTrack : null;

  const content = screen === "search" ? (
    <SearchScreen
      query={query}
      setQuery={setQuery}
      recentTerms={recentTerms}
      results={searchItems.length ? searchItems : fallbackResults}
      loading={searchLoading}
      offline={searchOffline}
      onBack={() => setScreen("tabs")}
      onCommitSearch={commitSearch}
      onOpen={openDetails}
      onPlay={playVideo}
    />
  ) : screen === "details" ? (
    <DetailsScreen
      video={selectedVideo}
      isFavorite={favorites.includes(selectedVideo.id)}
      loading={detailsLoading}
      resolving={playbackResolving}
      playbackError={playbackError}
      audioError={audioError}
      upNext={upNext}
      upNextLoading={upNextLoading}
      upNextLoadingMore={upNextLoadingMore}
      upNextHasMore={upNextHasMore}
      onLoadMore={loadMoreSuggestions}
      onBack={leaveDetails}
      onPlay={() => startPlayback()}
      onFullscreen={() => setScreen("videoPlayer")}
      onAudio={() => playAudio()}
      onFavorite={() => toggleFavorite()}
      onActions={() => setShowActions(true)}
      onOpenSuggestion={openDetails}
      playbackMode={playbackMode}
      videoRef={inlineVideoRef as React.RefObject<ExpoVideo>}
      miniPlayer={visibleMiniPlayer}
      miniPlaying={miniAudioPlaying}
      miniProgress={miniAudioProgress}
      onToggleMiniAudio={toggleMiniAudio}
    />
  ) : screen === "videoPlayer" ? (
    <VideoPlayerScreen
      video={selectedVideo}
      videoRef={inlineVideoRef as React.RefObject<ExpoVideo>}
      onBack={() => setScreen("details")}
      onAudio={() => {
        playAudio();
        setScreen("details");
      }}
    />
  ) : screen === "audioPlayer" ? (
    <AudioPlayerScreen video={selectedVideo} onBack={() => setScreen("tabs")} onDetails={() => setScreen("details")} />
  ) : (
    <TabsShell
      activeTab={activeTab}
      setActiveTab={setActiveTab}
      miniPlayer={visibleMiniPlayer}
      miniPlaying={miniAudioPlaying}
      miniProgress={miniAudioProgress}
      onMiniPress={() => undefined}
      onMiniPlayPress={toggleMiniAudio}
    >
      {activeTab === "home" && (
        <HomeScreen
          items={homeItems}
          activeCategory={homeCategory}
          loading={homeLoading}
          offline={homeOffline}
          onCategoryChange={setHomeCategory}
          onOpen={openDetails}
          onPlay={playVideo}
          onSave={(video) => toggleFavorite(video)}
          onMore={(video) => {
            setSelectedVideo(video);
            setShowActions(true);
          }}
          onSearch={() => setScreen("search")}
          onSettings={() => setActiveTab("settings")}
        />
      )}
      {activeTab === "downloads" && <DownloadsScreen downloads={downloads} setDownloads={setDownloads} onOpen={openDetails} />}
      {activeTab === "library" && (
        <LibraryScreen favorites={favorites} history={history} onOpen={openDetails} onPlay={playVideo} onActions={() => setShowActions(true)} />
      )}
      {activeTab === "settings" && <SettingsScreen />}
    </TabsShell>
  );

  return (
    <SafeAreaProvider>
      <View style={styles.app}>
        <StatusBar style="light" />
        {content}
        {showActions && (
          <ActionSheet
            video={selectedVideo}
            isFavorite={favorites.includes(selectedVideo.id)}
            onClose={() => setShowActions(false)}
            onDownload={(format) => {
              setShowActions(false);
              addDownload(format);
            }}
            onFavorite={() => {
              toggleFavorite();
              setShowActions(false);
            }}
          />
        )}
      </View>
    </SafeAreaProvider>
  );
}

function AppLogo({ large = false }: { large?: boolean }) {
  return (
    <View style={[styles.logoMark, large && styles.logoMarkLarge]}>
      <LinearGradient colors={["#06B6D4", "#7C3AED", "#EC4899"]} style={styles.logoGradient}>
        <Ionicons name="play" size={large ? 42 : 18} color="#DFFBFF" />
      </LinearGradient>
    </View>
  );
}

function SplashLikeHeader() {
  return (
    <ImageBackground source={{ uri: videos[1].hero }} blurRadius={28} style={styles.splash}>
      <LinearGradient colors={["rgba(7,8,12,0.2)", theme.bg]} style={StyleSheet.absoluteFill} />
      <AppLogo large />
      <Text style={styles.splashTitle}>NOVA</Text>
      <Text style={styles.splashSubtitle}>Your YouTube Media Hub</Text>
      <Text style={styles.splashFooter}>Music · Videos · Download · Library</Text>
    </ImageBackground>
  );
}

function TabsShell({
  activeTab,
  setActiveTab,
  miniPlayer,
  miniPlaying,
  miniProgress,
  onMiniPress,
  onMiniPlayPress,
  children
}: {
  activeTab: TabKey;
  setActiveTab: (tab: TabKey) => void;
  miniPlayer: Video | null;
  miniPlaying?: boolean;
  miniProgress?: number;
  onMiniPress: () => void;
  onMiniPlayPress?: () => void;
  children: React.ReactNode;
}) {
  return (
    <SafeAreaView style={styles.safe} edges={["left", "right", "bottom"]}>
      <View style={styles.main}>{children}</View>
      {miniPlayer && (
        <MiniPlayerBar
          title={miniPlayer.title}
          channel={miniPlayer.channel}
          thumb={miniPlayer.thumb}
          progress={miniProgress}
          playing={miniPlaying}
          onPress={onMiniPress}
          onPlayPress={onMiniPlayPress}
        />
      )}
      <View style={styles.tabBar}>
        <TabButton tab="home" activeTab={activeTab} label="Home" icon="home-outline" activeIcon="home" onPress={setActiveTab} />
        <TabButton tab="library" activeTab={activeTab} label="Library" icon="library-outline" activeIcon="library" onPress={setActiveTab} />
        <TabButton tab="downloads" activeTab={activeTab} label="Downloads" icon="download-outline" activeIcon="download" onPress={setActiveTab} />
        <TabButton tab="settings" activeTab={activeTab} label="Settings" icon="settings-outline" activeIcon="settings" onPress={setActiveTab} />
      </View>
    </SafeAreaView>
  );
}

function TabButton({
  tab,
  activeTab,
  label,
  icon,
  activeIcon,
  onPress
}: {
  tab: TabKey;
  activeTab: TabKey;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  activeIcon: keyof typeof Ionicons.glyphMap;
  onPress: (tab: TabKey) => void;
}) {
  const active = tab === activeTab;
  return (
    <Pressable style={styles.tabButton} onPress={() => onPress(tab)}>
      <Ionicons name={active ? activeIcon : icon} size={20} color={active ? theme.primary2 : theme.textMuted} />
      <Text style={[styles.tabLabel, active && styles.tabLabelActive]}>{label}</Text>
    </Pressable>
  );
}

function HomeScreen({
  items,
  activeCategory,
  loading,
  offline,
  onCategoryChange,
  onOpen,
  onPlay,
  onSave,
  onMore,
  onSearch,
  onSettings
}: {
  items: Video[];
  activeCategory: NovaCategory;
  loading: boolean;
  offline: boolean;
  onCategoryChange: (category: NovaCategory) => void;
  onOpen: (video: Video) => void;
  onPlay: (video: Video) => void;
  onSave: (video: Video) => void;
  onMore: (video: Video) => void;
  onSearch: () => void;
  onSettings: () => void;
}) {
  const [heroIndex, setHeroIndex] = useState(0);

  useEffect(() => {
    setHeroIndex(0);
  }, [activeCategory, items]);

  const featured = items[heroIndex] || items[0] || videos[0];
  const feed = items.filter((_, index) => index !== Math.min(heroIndex, Math.max(items.length - 1, 0)));
  const badgeCategory = featured.category && featured.category !== "all" ? featured.category : activeCategory === "all" ? "trending" : activeCategory;
  const badgeLabel = categoryLabel[badgeCategory] === "Discover" ? "Trending" : categoryLabel[badgeCategory];
  const mixed = activeCategory === "all";

  return (
    <View style={styles.homeNightjar}>
      <ScrollView contentContainerStyle={styles.homeNightjarContent} showsVerticalScrollIndicator={false}>
        <HeroMediaCard
          item={featured}
          badge={badgeLabel}
          dots={Math.min(4, items.length)}
          activeDot={heroIndex}
          onOpen={() => onOpen(featured)}
          onSearch={onSearch}
          onSettings={onSettings}
          onDotPress={setHeroIndex}
        />
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.nightFilters}>
          {homeCategories.map((category) => (
            <CategoryPill
              key={category.key}
              label={category.label}
              active={activeCategory === category.key}
              onPress={() => onCategoryChange(category.key)}
            />
          ))}
        </ScrollView>
        {(loading || offline) && (
          <View style={styles.homeStatus}>
            <Ionicons name={offline ? "cloud-offline-outline" : "sync-outline"} size={15} color={theme.primary2} />
            <Text style={styles.homeStatusText}>{loading ? "Loading videos..." : "Backend offline, showing local mock content."}</Text>
          </View>
        )}
        <View style={styles.nightFeed}>
          {feed.length === 0 && !loading && <EmptyState icon="videocam-outline" title="No items found" copy="Try another category or check the backend." />}
          {(feed.length ? feed : fallbackVideosFor(activeCategory).slice(1)).map((video) => (
            <MediaRow
              key={`night-${video.id}`}
              item={video}
              badge={video.live ? "Live" : mixed ? categoryLabel[video.category || "trending"] : undefined}
              onPress={() => onOpen(video)}
            />
          ))}
        </View>
        <View style={styles.homeScrollEnd} />
      </ScrollView>
    </View>
  );
}

function SearchScreen({
  query,
  setQuery,
  recentTerms,
  results,
  loading,
  offline,
  onBack,
  onCommitSearch,
  onOpen,
  onPlay
}: {
  query: string;
  setQuery: (text: string) => void;
  recentTerms: string[];
  results: Video[];
  loading: boolean;
  offline: boolean;
  onBack: () => void;
  onCommitSearch: (term?: string) => void;
  onOpen: (video: Video) => void;
  onPlay: (video: Video) => void;
}) {
  const insets = useSafeAreaInsets();
  return (
    <View style={styles.bgImage}>
      <ScrollView contentContainerStyle={[styles.scrollContent, { paddingTop: insets.top + 12 }]} showsVerticalScrollIndicator={false}>
        <View style={styles.searchHeader}>
          <IconButton icon="chevron-back" onPress={onBack} />
          <View style={[styles.searchPill, styles.searchInputWrap]}>
            <Ionicons name="search" size={16} color={theme.muted} />
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder="Search videos..."
              placeholderTextColor={theme.textMuted}
              style={styles.searchInput}
              returnKeyType="search"
              onSubmitEditing={() => onCommitSearch()}
            />
            {query.length > 0 && (
              <Pressable onPress={() => setQuery("")}>
                <Ionicons name="close" size={16} color={theme.muted} />
              </Pressable>
            )}
          </View>
        </View>
        <FilterTabs labels={["All", "Videos", "Channels", "Playlists"]} />
        {query.trim() ? (
          <>
            <Text style={styles.screenTitleSmall}>Search Results</Text>
            {loading && <InlineStatus icon="sync-outline" text="Searching..." />}
            {offline && <InlineStatus icon="cloud-offline-outline" text="Backend offline, showing local fallback results." />}
            {!loading && results.length === 0 && <EmptyState icon="search-outline" title="No results" copy="Try a different search query." />}
            <View style={styles.searchResults}>
              {results.map((video) => (
                <MediaRow key={video.id} item={video} onPress={() => onOpen(video)} onPlay={() => onPlay(video)} />
              ))}
            </View>
          </>
        ) : (
          <>
            <View style={styles.inlineBetween}>
              <Text style={styles.screenTitleSmall}>Recent searches</Text>
              <Text style={styles.clearText}>Clear all</Text>
            </View>
            {recentTerms.map((term) => (
              <Pressable key={term} style={styles.searchLine} onPress={() => onCommitSearch(term)}>
                <Ionicons name="time-outline" size={18} color={theme.muted} />
                <Text style={styles.searchLineText}>{term}</Text>
              </Pressable>
            ))}
            <Text style={styles.screenTitleSmall}>Suggestions</Text>
            {suggestions.map((term) => (
              <Pressable key={term} style={styles.searchLine} onPress={() => onCommitSearch(term)}>
                <Ionicons name="search" size={18} color={theme.text} />
                <Text style={styles.searchLineText}>{term}</Text>
              </Pressable>
            ))}
          </>
        )}
      </ScrollView>
    </View>
  );
}

function ContentPill({ label, icon }: { label: string; icon: keyof typeof Ionicons.glyphMap }) {
  return (
    <View style={styles.contentPill}>
      <Ionicons name={icon} size={14} color={theme.primary2} />
      <Text style={styles.contentPillText}>{label}</Text>
    </View>
  );
}

function HomeListItem({ video, onOpen }: { video: Video; onOpen: (video: Video) => void }) {
  return (
    <Pressable style={styles.homeListItem} onPress={() => onOpen(video)}>
      <Image source={{ uri: video.thumb }} style={styles.homeListThumb} />
      <View style={styles.homeListCopy}>
        <ContentPill label={video.live ? "Live" : categoryLabel[video.category || "trending"]} icon={video.live ? "radio-outline" : "videocam-outline"} />
        <Text numberOfLines={2} style={styles.homeListTitle}>{video.title}</Text>
        <Text numberOfLines={1} style={styles.homeListMeta}>{video.channel} · {video.duration}</Text>
      </View>
      <Ionicons name="chevron-forward" size={22} color="rgba(255,255,255,0.5)" />
    </Pressable>
  );
}

function DetailsScreen({
  video,
  isFavorite,
  loading,
  resolving,
  playbackError,
  audioError,
  upNext,
  upNextLoading,
  upNextLoadingMore,
  upNextHasMore,
  onLoadMore,
  onBack,
  onPlay,
  onFullscreen,
  onAudio,
  onFavorite,
  onActions,
  onOpenSuggestion,
  playbackMode,
  videoRef,
  miniPlayer,
  miniPlaying,
  miniProgress,
  onToggleMiniAudio
}: {
  video: Video;
  isFavorite: boolean;
  loading: boolean;
  resolving: boolean;
  playbackError: string | null;
  audioError: string | null;
  upNext: Video[];
  upNextLoading: boolean;
  upNextLoadingMore: boolean;
  upNextHasMore: boolean;
  onLoadMore: () => void;
  onBack: () => void;
  onPlay: () => void;
  onFullscreen: () => void;
  onAudio: () => void;
  onFavorite: () => void;
  onActions: () => void;
  onOpenSuggestion: (video: Video) => void;
  playbackMode: PlaybackMode;
  videoRef: React.RefObject<ExpoVideo>;
  miniPlayer: Video | null;
  miniPlaying: boolean;
  miniProgress: number;
  onToggleMiniAudio: () => void;
}) {
  const insets = useSafeAreaInsets();
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const playingRef = useRef(false);
  const [showFormats, setShowFormats] = useState(false);
  const [downloadNotice, setDownloadNotice] = useState(false);
  const [overlayVisible, setOverlayVisible] = useState(true);
  const { source, useProxy, streamError, buffering, onError, onStatus } = useInlineStream(video);
  const formats = downloadFormatsFor(video);
  const videoMode = playbackMode === "video";
  const hasStream = Boolean(video.streamUrl);
  const playerError = videoMode ? streamError || playbackError : null;
  const inlineVideo = videoMode && hasStream && video.playbackKind === "video" && !playerError;
  const showLoading = videoMode && (resolving || (inlineVideo && buffering));

  useEffect(() => {
    if (videoMode) return;
    videoRef.current?.pauseAsync().catch(() => undefined);
    videoRef.current?.unloadAsync().catch(() => undefined);
  }, [videoMode]);

  const clearHideTimer = () => {
    if (hideTimer.current) {
      clearTimeout(hideTimer.current);
      hideTimer.current = null;
    }
  };

  const scheduleHide = () => {
    clearHideTimer();
    hideTimer.current = setTimeout(() => setOverlayVisible(false), 2000);
  };

  const revealOverlay = () => {
    setOverlayVisible(true);
    if (playingRef.current) scheduleHide();
  };

  const onVideoStatus = (status: AVPlaybackStatus) => {
    const next = onStatus(status);
    if (!next.playing || next.buffering) {
      playingRef.current = next.playing;
      setOverlayVisible(true);
      clearHideTimer();
      return;
    }
    const justStarted = !playingRef.current;
    playingRef.current = true;
    if (justStarted) {
      setOverlayVisible(true);
      scheduleHide();
    }
  };

  useEffect(() => {
    setShowFormats(false);
    setDownloadNotice(false);
    setOverlayVisible(true);
    playingRef.current = false;
    clearHideTimer();
    return () => clearHideTimer();
  }, [video.id, video.streamUrl]);

  return (
    <SafeAreaView style={styles.safe} edges={["left", "right", "bottom"]}>
      <ScrollView
        style={styles.detailScreen}
        contentContainerStyle={[styles.detailScrollContent, miniPlayer ? styles.detailScrollWithMini : null]}
        showsVerticalScrollIndicator={false}
        scrollEventThrottle={16}
        onScroll={({ nativeEvent }) => {
          const { layoutMeasurement, contentOffset, contentSize } = nativeEvent;
          if (layoutMeasurement.height + contentOffset.y >= contentSize.height - 280) onLoadMore();
        }}
      >
        <View style={[styles.inlinePlayer, { paddingTop: insets.top }]}>
          <View style={styles.inlineStage}>
            {inlineVideo ? (
              <ExpoVideo
                ref={videoRef}
                key={`${useProxy ? "proxy" : "direct"}-${video.id}`}
                source={source}
                style={StyleSheet.absoluteFill}
                resizeMode={ResizeMode.CONTAIN}
                shouldPlay
                useNativeControls
                onPlaybackStatusUpdate={onVideoStatus}
                onError={onError}
              />
            ) : (
              <ImageBackground source={{ uri: video.thumb || video.hero }} style={StyleSheet.absoluteFill} imageStyle={styles.inlinePoster}>
                <View style={styles.inlineScrim} />
                {playerError ? (
                  <View style={styles.inlinePlayHit} pointerEvents="none">
                    <Text style={styles.inlinePlayerStatus}>{playerError}</Text>
                  </View>
                ) : videoMode && resolving ? null : (
                  <Pressable style={styles.inlinePlayHit} onPress={onPlay}>
                    <View style={styles.heroPlayGradient}>
                      <Ionicons name="play" size={22} color="#171209" />
                    </View>
                  </Pressable>
                )}
                {!(videoMode && resolving) && !playerError ? <DurationBadge duration={video.duration} /> : null}
              </ImageBackground>
            )}
            {showLoading ? (
              <View style={styles.inlinePlayHit} pointerEvents="none">
                <View style={styles.heroPlayGradient}>
                  <Ionicons name="hourglass-outline" size={22} color="#171209" />
                </View>
                <Text style={styles.inlinePlayerStatus}>Loading video...</Text>
              </View>
            ) : null}
            {inlineVideo && !overlayVisible ? (
              <Pressable style={styles.inlineTapCatch} onPress={revealOverlay} />
            ) : null}
            {(!inlineVideo || overlayVisible) ? (
              <View style={styles.inlineChrome}>
                <IconButton icon="chevron-back" onPress={onBack} />
                <IconButton icon="scan-outline" onPress={onFullscreen} />
              </View>
            ) : null}
          </View>
        </View>
        <View style={styles.detailBody}>
          {loading && <InlineStatus icon="sync-outline" text="Loading video details..." />}
          {videoMode && resolving && <InlineStatus icon="sync-outline" text="Loading video..." />}
          {playerError ? <InlineStatus icon="alert-circle-outline" text={playerError} /> : null}
          {audioError ? <InlineStatus icon="alert-circle-outline" text={audioError} /> : null}
          {downloadNotice ? <InlineStatus icon="download-outline" text="Download coming next" /> : null}
          <Text numberOfLines={3} style={styles.detailTitle}>{video.title}</Text>
          <View style={styles.channelRow}>
            <Image source={{ uri: video.avatar }} style={styles.avatar} />
            <View style={styles.channelCopy}>
              <Text style={styles.channelName}>{video.channel} <Text style={styles.verified}>●</Text></Text>
              <Text style={styles.videoMeta}>{publicMeta(video.views, video.duration, video.age)}</Text>
            </View>
          </View>
          <View style={styles.secondaryActions}>
            <RoundAction icon={isFavorite ? "heart" : "heart-outline"} label="Like" active={isFavorite} onPress={onFavorite} />
            <RoundAction icon="share-social-outline" label="Share" />
            <RoundAction icon="musical-notes-outline" label="Audio" onPress={onAudio} />
            <RoundAction icon="download-outline" label="Download" onPress={() => setShowFormats(true)} />
            <RoundAction icon="ellipsis-horizontal" label="More" onPress={onActions} />
          </View>
          <Text style={styles.screenTitleSmall}>Up next</Text>
          {upNextLoading ? <InlineStatus icon="sync-outline" text="Loading suggestions..." /> : null}
          <View style={styles.upNextList}>
            {(upNext.length ? upNext : fallbackVideosFor(video.category || "trending").filter((item) => item.id !== video.id)).map((item) => (
              <MediaRow key={`upnext-${item.id}`} item={item} onPress={() => onOpenSuggestion(item)} />
            ))}
          </View>
          {upNextLoadingMore ? <InlineStatus icon="sync-outline" text="Loading more..." /> : null}
          {!upNextLoading && !upNextLoadingMore && !upNextHasMore && upNext.length > 0 ? (
            <Text style={styles.upNextEnd}>No more suggestions</Text>
          ) : null}
        </View>
      </ScrollView>
      {miniPlayer ? (
        <MiniPlayerBar
          title={miniPlayer.title}
          channel={miniPlayer.channel}
          thumb={miniPlayer.thumb}
          progress={miniProgress}
          playing={miniPlaying}
          bottom={12}
          onPress={() => undefined}
          onPlayPress={onToggleMiniAudio}
        />
      ) : null}
      <Modal visible={showFormats} transparent animationType="slide" onRequestClose={() => setShowFormats(false)}>
        <Pressable style={styles.sheetBackdrop} onPress={() => setShowFormats(false)}>
          <Pressable style={styles.formatSheet} onPress={() => undefined}>
            <View style={styles.sheetHandle} />
            <Text style={styles.sheetTitle}>Download</Text>
            <Text style={styles.sheetCopy}>Choose a format. File downloads come in the next phase.</Text>
            {formats.map((format) => (
              <Pressable
                key={format.formatId}
                style={styles.sheetRow}
                onPress={() => {
                  setShowFormats(false);
                  setDownloadNotice(true);
                }}
              >
                <View style={styles.formatIcon}>
                  <Ionicons name={format.type === "audio" ? "musical-notes-outline" : "videocam-outline"} size={18} color="#fff" />
                </View>
                <View style={styles.resultCopy}>
                  <Text style={styles.resultTitle}>{downloadRowTitle(format)}</Text>
                  <Text style={styles.videoMeta}>{downloadRowMeta(format)}</Text>
                </View>
                <Text style={styles.formatSoon}>Coming next</Text>
              </Pressable>
            ))}
            <Pressable style={styles.sheetClose} onPress={() => setShowFormats(false)}>
              <Text style={styles.sheetCloseText}>Close</Text>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>
    </SafeAreaView>
  );
}

function VideoPlayerScreen({
  video,
  videoRef,
  onBack,
  onAudio
}: {
  video: Video;
  videoRef: React.RefObject<ExpoVideo>;
  onBack: () => void;
  onAudio: () => void;
}) {
  const hasStream = Boolean(video.streamUrl) && video.playbackKind === "video";
  const { source, useProxy, streamError, buffering, onError, onStatus } = useInlineStream(video);

  return (
    <SafeAreaView style={styles.playerSafe} edges={["left", "right", "bottom"]}>
      <View style={styles.fullPlayer}>
        {hasStream && !streamError ? (
          <ExpoVideo
            ref={videoRef}
            key={`${useProxy ? "proxy" : "direct"}-${video.id}`}
            source={source}
            style={StyleSheet.absoluteFill}
            resizeMode={ResizeMode.CONTAIN}
            shouldPlay
            useNativeControls
            onPlaybackStatusUpdate={onStatus}
            onError={onError}
          />
        ) : null}
        {hasStream && !streamError && buffering ? (
          <View style={styles.inlinePlayHit} pointerEvents="none">
            <Text style={styles.inlinePlayerStatus}>Loading video...</Text>
          </View>
        ) : null}
        {hasStream && streamError ? (
          <View style={styles.playerError}>
            <Text style={styles.playerErrorText}>{streamError}</Text>
          </View>
        ) : !hasStream ? (
          <ImageBackground source={{ uri: video.hero }} style={StyleSheet.absoluteFill}>
            <LinearGradient colors={["rgba(7,8,12,0.18)", "rgba(7,8,12,0.08)", "rgba(7,8,12,0.95)"]} style={StyleSheet.absoluteFill} />
            <View style={styles.seekCluster}>
              <RoundSeek label="-10" />
              <Pressable style={styles.pauseButton}>
                <Ionicons name="pause" size={34} color="#fff" />
              </Pressable>
              <RoundSeek label="+10" />
            </View>
          </ImageBackground>
        ) : null}
        <View style={styles.floatingTop}>
          <IconCircle icon="chevron-back" onPress={onBack} />
          <View style={styles.headerActions}>
            <IconCircle icon="tv-outline" />
            <IconCircle icon="settings-outline" />
          </View>
        </View>
        <View style={styles.playerBottom}>
          {!hasStream ? (
            <>
              <View style={styles.timeRow}>
                <Text style={styles.timeText}>2:34</Text>
                <Text style={styles.timeText}>12:42</Text>
              </View>
              <ProgressBar value={24} />
            </>
          ) : null}
          <Text style={styles.playerTitle}>{video.title}</Text>
          <Text style={styles.videoMeta}>{video.channel}</Text>
          <View style={styles.playerControls}>
            <ControlPill icon="lock-closed-outline" />
            <ControlPill text={video.playbackKind === "audio" ? "Audio" : "1.0x"} />
            <ControlPill text={hasStream ? "Live stream" : "1080p"} />
            <ControlPill icon="albums-outline" />
            <ControlPill icon="musical-notes-outline" onPress={onAudio} />
          </View>
        </View>
      </View>
    </SafeAreaView>
  );
}

function AudioPlayerScreen({ video, onBack, onDetails }: { video: Video; onBack: () => void; onDetails: () => void }) {
  const [streamError, setStreamError] = useState<string | null>(null);

  useEffect(() => {
    if (!video.streamUrl) return;
    let sound: Audio.Sound | undefined;
    let cancelled = false;
    setStreamError(null);

    const play = (uri: string, headers?: Record<string, string>) =>
      Audio.Sound.createAsync({ uri, headers }, { shouldPlay: true });

    play(video.streamUrl, video.streamHeaders)
      .then(({ sound: next }) => {
        if (cancelled) {
          next.unloadAsync();
          return;
        }
        sound = next;
      })
      .catch(() => {
        if (cancelled) return;
        play(getStreamProxyUrl(video.id))
          .then(({ sound: next }) => {
            if (cancelled) {
              next.unloadAsync();
              return;
            }
            sound = next;
          })
          .catch(() => {
            if (!cancelled) setStreamError(PLAYBACK_FAIL_TEXT);
          });
      });

    return () => {
      cancelled = true;
      sound?.unloadAsync();
    };
  }, [video.id, video.streamUrl, video.streamHeaders]);

  return (
    <SafeAreaView style={styles.safe} edges={["left", "right", "bottom"]}>
      <ImageBackground source={{ uri: video.hero }} blurRadius={30} style={styles.audioScreen}>
        <LinearGradient colors={["rgba(7,8,12,0.58)", theme.bg]} style={StyleSheet.absoluteFill} />
        <View style={styles.floatingTop}>
          <IconCircle icon="chevron-back" onPress={onBack} />
          <IconCircle icon="ellipsis-vertical" onPress={onDetails} />
        </View>
        <Image source={{ uri: video.thumb }} style={styles.albumArt} />
        <Text style={styles.audioTitle}>{video.title}</Text>
        <Text style={styles.audioArtist}>{video.channel}</Text>
        {streamError ? <Text style={styles.playerErrorText}>{streamError}</Text> : null}
        <View style={styles.audioProgress}>
          <ProgressBar value={54} />
          <View style={styles.timeRow}>
            <Text style={styles.timeText}>2:15</Text>
            <Text style={styles.timeText}>4:32</Text>
          </View>
        </View>
        <View style={styles.audioControls}>
          <Ionicons name="shuffle-outline" size={22} color="#fff" />
          <Ionicons name="play-skip-back" size={24} color="#fff" />
          <Pressable style={styles.audioMainButton}>
            <Ionicons name="pause" size={30} color="#fff" />
          </Pressable>
          <Ionicons name="play-skip-forward" size={24} color="#fff" />
          <Ionicons name="repeat-outline" size={22} color="#fff" />
        </View>
        <View style={styles.upNext}>
          <Text style={styles.upNextLabel}>Up Next</Text>
          <ResultMini video={videos[4]} />
        </View>
      </ImageBackground>
    </SafeAreaView>
  );
}

function DownloadsScreen({
  downloads,
  setDownloads,
  onOpen
}: {
  downloads: Download[];
  setDownloads: React.Dispatch<React.SetStateAction<Download[]>>;
  onOpen: (video: Video) => void;
}) {
  const active = downloads.filter((item) => item.status === "active");
  const paused = downloads.filter((item) => item.status === "paused");
  const completed = downloads.filter((item) => item.status === "completed");
  const failed = downloads.filter((item) => item.status === "failed");
  const inProgress = [...active, ...paused, ...failed];
  return (
    <View style={styles.plainScreen}>
      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        <View style={styles.headerRow}>
          <Text style={styles.screenTitle}>Downloads</Text>
          <IconCircle icon="settings-outline" />
        </View>
        <FilterTabs labels={[`Active (${inProgress.length})`, `Completed (${completed.length})`]} />
        <View style={styles.storageCard}>
          <View style={styles.inlineBetween}>
            <Text style={styles.storageLabel}>Storage</Text>
            <Text style={styles.videoMeta}>68% used · 42.6 GB / 64 GB</Text>
          </View>
          <ProgressBar value={68} />
        </View>
        <Text style={styles.screenTitleSmall}>Active downloads</Text>
        {inProgress.map((item) => (
          <DownloadCard
            key={item.id}
            item={item}
            onOpen={onOpen}
            onToggle={() =>
              setDownloads((rows) =>
                rows.map((row) => {
                  if (row.id !== item.id) return row;
                  if (row.status === "failed") return { ...row, status: "active", speed: "3.8 MB/s" };
                  if (row.status === "paused") return { ...row, status: "active", speed: "4.8 MB/s" };
                  return { ...row, status: "paused", speed: "Paused" };
                })
              )
            }
            onCancel={() => setDownloads((rows) => rows.filter((row) => row.id !== item.id))}
          />
        ))}
        <Text style={styles.screenTitleSmall}>Completed</Text>
        {completed.map((item) => (
          <Pressable key={item.id} onPress={() => onOpen(item.video)}>
            <ResultMini video={item.video} meta={`${item.format.replace("Audio - ", "")} · ${item.size}`} completed />
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
}

function LibraryScreen({
  favorites,
  history,
  onOpen,
  onPlay,
  onActions
}: {
  favorites: string[];
  history: string[];
  onOpen: (video: Video) => void;
  onPlay: (video: Video) => void;
  onActions: () => void;
}) {
  const favoriteVideos = videos.filter((video) => favorites.includes(video.id));
  const historyVideos = history.map((id) => videos.find((video) => video.id === id)).filter(Boolean) as Video[];
  const savedVideos = [...favoriteVideos, ...historyVideos.filter((video) => !favorites.includes(video.id))];
  return (
    <View style={styles.plainScreen}>
      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        <View style={styles.headerRow}>
          <Text style={styles.screenTitle}>Library</Text>
          <IconCircle icon="settings-outline" />
        </View>
        <View style={styles.profileCard}>
          <AppLogo />
          <View>
            <Text style={styles.channelName}>NOVA</Text>
            <Text style={styles.videoMeta}>Media Hub · Local library</Text>
          </View>
        </View>
        <View style={styles.libraryGrid}>
          <LibraryTile icon="heart" label="Favorites" value={String(favoriteVideos.length)} />
          <LibraryTile icon="time" label="History" value={String(historyVideos.length)} />
          <LibraryTile icon="download" label="Downloads" value="13" />
          <LibraryTile icon="list" label="Playlists" value="4" />
        </View>
        <Text style={styles.screenTitleSmall}>Favorites</Text>
        {favoriteVideos.length === 0 && <EmptyState icon="heart-outline" title="No favorites yet" copy="Save videos from details or the action sheet." />}
        {favoriteVideos.map((video) => (
          <LibraryRow key={video.id} video={video} onOpen={onOpen} onPlay={onPlay} onActions={onActions} />
        ))}
        <Text style={styles.screenTitleSmall}>Recently watched</Text>
        {historyVideos.map((video) => (
          <LibraryRow key={video.id} video={video} onOpen={onOpen} onPlay={onPlay} onActions={onActions} />
        ))}
        <Text style={styles.screenTitleSmall}>Your saved content</Text>
        {savedVideos.map((video) => (
          <LibraryRow key={`saved-${video.id}`} video={video} onOpen={onOpen} onPlay={onPlay} onActions={onActions} />
        ))}
      </ScrollView>
    </View>
  );
}

function SettingsScreen() {
  const rows: Array<{ icon: keyof typeof Ionicons.glyphMap; label: string; value?: string }> = [
    { icon: "moon-outline", label: "Appearance", value: "Dark" },
    { icon: "language-outline", label: "Language", value: "English" },
    { icon: "play-outline", label: "Playback", value: "Auto" },
    { icon: "download-outline", label: "Downloads", value: "Wi-Fi" },
    { icon: "folder-outline", label: "Storage", value: "42.6 GB" },
    { icon: "notifications-outline", label: "Notifications", value: "On" },
    { icon: "information-circle-outline", label: "About" }
  ];

  return (
    <View style={styles.plainScreen}>
      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        <View style={styles.headerRow}>
          <Text style={styles.screenTitle}>Settings</Text>
          <IconCircle icon="settings-outline" />
        </View>
        <View style={styles.profileCard}>
          <AppLogo />
          <View>
            <Text style={styles.channelName}>NOVA</Text>
            <Text style={styles.videoMeta}>YouTube Media Hub · Local only</Text>
          </View>
        </View>
        <View style={styles.settingsList}>
          {rows.map((row) => (
            <Pressable key={row.label} style={styles.settingsRow}>
              <Ionicons name={row.icon} size={20} color="#fff" />
              <Text style={styles.settingsLabel}>{row.label}</Text>
              {row.value && <Text style={styles.settingsValue}>{row.value}</Text>}
              <Ionicons name="chevron-forward" size={16} color="rgba(255,255,255,0.42)" />
            </Pressable>
          ))}
        </View>
      </ScrollView>
    </View>
  );
}

function ActionSheet({
  video,
  isFavorite,
  onClose,
  onDownload,
  onFavorite
}: {
  video: Video;
  isFavorite: boolean;
  onClose: () => void;
  onDownload: (format: Format) => void;
  onFavorite: () => void;
}) {
  return (
    <View style={styles.sheetBackdrop}>
      <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
      <BlurView intensity={34} tint="dark" style={styles.actionSheet}>
        <View style={styles.sheetHandle} />
        <ResultMini video={video} meta="4:23 · MP4 · 1080p" />
        <SheetAction icon="download-outline" label="Download (Video)" onPress={() => onDownload("Video - 1080p (MP4)")} />
        <SheetAction icon="musical-notes-outline" label="Download (MP3)" onPress={() => onDownload("Audio - MP3 (320kbps)")} />
        <SheetAction icon={isFavorite ? "heart" : "heart-outline"} label={isFavorite ? "Remove from Favorites" : "Add to Favorites"} onPress={onFavorite} />
        <SheetAction icon="list-outline" label="Add to Playlist" />
        <SheetAction icon="share-social-outline" label="Share" />
        <SheetAction icon="link-outline" label="Copy Link" />
        <Pressable style={styles.cancelButton} onPress={onClose}>
          <Text style={styles.cancelText}>Cancel</Text>
        </Pressable>
      </BlurView>
    </View>
  );
}

function MiniPlayer({ video, onPress }: { video: Video; onPress: () => void }) {
  return (
    <Pressable style={styles.miniWrap} onPress={onPress}>
      <BlurView intensity={28} tint="dark" style={styles.miniPlayer}>
        <Image source={{ uri: video.thumb }} style={styles.miniThumb} />
        <View style={styles.miniCopy}>
          <Text numberOfLines={1} style={styles.miniTitle}>{video.title}</Text>
          <Text numberOfLines={1} style={styles.videoMeta}>{video.channel}</Text>
          <ProgressBar value={44} slim />
        </View>
        <Pressable style={styles.miniPause}>
          <Ionicons name="pause" size={18} color="#fff" />
        </Pressable>
        <Ionicons name="chevron-up" size={18} color={theme.muted} />
      </BlurView>
    </Pressable>
  );
}

function ResultRow({ video, onOpen, onPlay }: { video: Video; onOpen: (video: Video) => void; onPlay: (video: Video) => void }) {
  return (
    <Pressable style={styles.resultRow} onPress={() => onOpen(video)}>
      <View style={styles.resultThumbWrap}>
        <Image source={{ uri: video.thumb }} style={styles.resultThumb} />
        <DurationBadge duration={video.duration} compact />
      </View>
      <View style={styles.resultCopy}>
        <Text numberOfLines={2} style={styles.resultTitle}>{video.title}</Text>
        <Text numberOfLines={1} style={styles.videoMeta}>{video.channel}</Text>
        <Text numberOfLines={1} style={styles.videoMeta}>{publicMeta(video.views, video.age)}</Text>
      </View>
      <Pressable onPress={() => onPlay(video)} style={styles.inlineIcon}>
        <Ionicons name="play" size={18} color="#fff" />
      </Pressable>
    </Pressable>
  );
}

function DownloadCard({
  item,
  onOpen,
  onToggle,
  onCancel
}: {
  item: Download;
  onOpen: (video: Video) => void;
  onToggle: () => void;
  onCancel: () => void;
}) {
  const statusLabel = item.status === "failed" ? "Failed" : item.status === "paused" ? "Paused" : `${item.progress}% · ${item.speed}`;
  const actionIcon = item.status === "failed" || item.status === "paused" ? "play" : "pause";
  return (
    <Pressable style={styles.downloadCard} onPress={() => onOpen(item.video)}>
      <Image source={{ uri: item.video.thumb }} style={styles.downloadThumb} />
      <View style={styles.downloadCopy}>
        <Text numberOfLines={1} style={styles.resultTitle}>{item.video.title}</Text>
        <Text style={styles.videoMeta}>{item.format.replace("Video - ", "")}</Text>
        <ProgressBar value={item.progress} slim />
        <Text style={[styles.videoMeta, item.status === "failed" && styles.failedText]}>{statusLabel}</Text>
      </View>
      <Pressable style={styles.pauseMini} onPress={onToggle}>
        <Ionicons name={actionIcon} size={18} color="#fff" />
      </Pressable>
      <Pressable style={styles.cancelMini} onPress={onCancel}>
        <Ionicons name="close" size={18} color="#fff" />
      </Pressable>
    </Pressable>
  );
}

function LibraryRow({
  video,
  onOpen,
  onPlay,
  onActions
}: {
  video: Video;
  onOpen: (video: Video) => void;
  onPlay: (video: Video) => void;
  onActions: () => void;
}) {
  return (
    <Pressable style={styles.libraryRow} onPress={() => onOpen(video)}>
      <Image source={{ uri: video.thumb }} style={styles.libraryThumb} />
      <View style={styles.resultCopy}>
        <Text numberOfLines={1} style={styles.resultTitle}>{video.title}</Text>
        <Text numberOfLines={1} style={styles.videoMeta}>{video.channel}</Text>
        <View style={styles.rowActions}>
          <Pressable onPress={() => onPlay(video)} style={styles.rowActionButton}>
            <Ionicons name="play" size={14} color="#fff" />
            <Text style={styles.rowActionText}>Play</Text>
          </Pressable>
          <Pressable onPress={onActions} style={styles.rowActionButton}>
            <Ionicons name="ellipsis-horizontal" size={16} color="#fff" />
          </Pressable>
        </View>
      </View>
    </Pressable>
  );
}

function ResultMini({ video, meta, completed }: { video: Video; meta?: string; completed?: boolean }) {
  return (
    <View style={styles.resultMini}>
      <Image source={{ uri: video.thumb }} style={styles.resultMiniThumb} />
      <View style={styles.resultCopy}>
        <Text numberOfLines={1} style={styles.resultTitle}>{video.title}</Text>
        <Text numberOfLines={1} style={styles.videoMeta}>{meta ?? video.channel}</Text>
        {completed && <Text style={styles.completedText}>✓ Completed · 2 min ago</Text>}
      </View>
    </View>
  );
}

function FilterTabs({ labels }: { labels: string[] }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterRow}>
      {labels.map((label, index) => (
        <View key={label} style={[styles.filterChip, index === 0 && styles.filterChipActive]}>
          <Text style={[styles.filterText, index === 0 && styles.filterTextActive]}>{label}</Text>
        </View>
      ))}
    </ScrollView>
  );
}

function FormatRow({
  icon,
  label,
  size,
  onPress
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: Format;
  size: string;
  onPress: () => void;
}) {
  return (
    <Pressable style={styles.formatRow} onPress={onPress}>
      <View style={styles.formatIcon}>
        <Ionicons name={icon} size={18} color="#fff" />
      </View>
      <View style={styles.resultCopy}>
        <Text style={styles.resultTitle}>{label}</Text>
        <Text style={styles.videoMeta}>{size}</Text>
      </View>
      <View style={styles.downloadIcon}>
        <Ionicons name="download-outline" size={18} color="#fff" />
      </View>
    </Pressable>
  );
}

function SectionTitle({ title, action }: { title: string; action?: string }) {
  return (
    <View style={styles.sectionTitle}>
      <Text style={styles.sectionText}>{title}</Text>
      {action && <Text style={styles.sectionAction}>{action} ›</Text>}
    </View>
  );
}

function RoundAction({
  icon,
  label,
  active,
  onPress
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  active?: boolean;
  onPress?: () => void;
}) {
  return (
    <Pressable style={styles.roundAction} onPress={onPress}>
      <View style={[styles.roundActionIcon, active && styles.roundActionActive]}>
        <Ionicons name={icon} size={20} color="#fff" />
      </View>
      <Text style={styles.roundActionLabel}>{label}</Text>
    </Pressable>
  );
}

function IconCircle({ icon, onPress }: { icon: keyof typeof Ionicons.glyphMap; onPress?: () => void }) {
  return (
    <Pressable style={styles.iconCircle} onPress={onPress}>
      <Ionicons name={icon} size={20} color="#fff" />
    </Pressable>
  );
}

function SheetAction({ icon, label, onPress }: { icon: keyof typeof Ionicons.glyphMap; label: string; onPress?: () => void }) {
  return (
    <Pressable style={styles.sheetAction} onPress={onPress}>
      <Ionicons name={icon} size={20} color="#fff" />
      <Text style={styles.sheetActionText}>{label}</Text>
      <Ionicons name="chevron-forward" size={16} color="rgba(255,255,255,0.35)" />
    </Pressable>
  );
}

function LibraryTile({ icon, label, value }: { icon: keyof typeof Ionicons.glyphMap; label: string; value: string }) {
  return (
    <View style={styles.libraryTile}>
      <Ionicons name={icon} size={20} color={theme.primary2} />
      <Text style={styles.libraryValue}>{value}</Text>
      <Text style={styles.videoMeta}>{label}</Text>
    </View>
  );
}

function EmptyState({ icon, title, copy }: { icon: keyof typeof Ionicons.glyphMap; title: string; copy: string }) {
  return (
    <View style={styles.emptyState}>
      <Ionicons name={icon} size={24} color={theme.primary2} />
      <Text style={styles.emptyTitle}>{title}</Text>
      <Text style={styles.emptyCopy}>{copy}</Text>
    </View>
  );
}

function InlineStatus({ icon, text }: { icon: keyof typeof Ionicons.glyphMap; text: string }) {
  return (
    <View style={styles.inlineStatus}>
      <Ionicons name={icon} size={16} color={theme.primary2} />
      <Text style={styles.inlineStatusText}>{text}</Text>
    </View>
  );
}

function ControlPill({ icon, text, onPress }: { icon?: keyof typeof Ionicons.glyphMap; text?: string; onPress?: () => void }) {
  return (
    <Pressable style={styles.controlPill} onPress={onPress}>
      {icon ? <Ionicons name={icon} size={18} color="#fff" /> : <Text style={styles.controlText}>{text}</Text>}
    </Pressable>
  );
}

function RoundSeek({ label }: { label: string }) {
  return (
    <View style={styles.seekButton}>
      <Text style={styles.seekText}>{label}</Text>
    </View>
  );
}

function ProgressBar({ value, slim }: { value: number; slim?: boolean }) {
  return (
    <View style={[styles.progressTrack, slim && styles.progressSlim]}>
      <LinearGradient colors={["#F8D77E", theme.primary, "#946C1B"]} style={[styles.progressFill, { width: `${value}%` }]} />
    </View>
  );
}

function DurationBadge({ duration, compact, raised }: { duration: string; compact?: boolean; raised?: boolean }) {
  return (
    <View style={[styles.durationBadge, raised && styles.durationRaised, compact && styles.durationCompact]}>
      <Text style={styles.durationText}>{duration}</Text>
    </View>
  );
}

function GradientOverlay() {
  return <LinearGradient colors={["transparent", "rgba(7,8,12,0.9)"]} style={StyleSheet.absoluteFill} />;
}

const styles = StyleSheet.create({
  app: {
    flex: 1,
    backgroundColor: theme.bg
  },
  safe: {
    flex: 1,
    backgroundColor: theme.bg
  },
  main: {
    flex: 1
  },
  bgImage: {
    flex: 1,
    backgroundColor: theme.bg
  },
  homeNightjar: {
    flex: 1,
    backgroundColor: theme.bg
  },
  homeHeader: {
    paddingHorizontal: 18,
    paddingBottom: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between"
  },
  homeHeaderCopy: {
    flex: 1,
    minWidth: 0,
    paddingRight: 12,
    justifyContent: "center"
  },
  homeBrand: {
    color: theme.text,
    fontSize: 22,
    letterSpacing: 3,
    fontWeight: "800"
  },
  homeSubtitle: {
    color: theme.muted,
    fontSize: 13,
    marginTop: 3
  },
  homeHeaderActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8
  },
  homeNightjarContent: {
    paddingBottom: 24
  },
  nightFilters: {
    paddingHorizontal: 16,
    paddingTop: 6,
    paddingBottom: 8,
    gap: 8
  },
  homeScrollEnd: {
    height: 168
  },
  nightFeed: {
    paddingHorizontal: 16,
    gap: 8
  },
  searchResults: {
    gap: 8
  },
  contentPill: {
    alignSelf: "flex-start",
    minHeight: 24,
    borderRadius: 12,
    paddingHorizontal: 9,
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: "rgba(0,0,0,0.56)",
    borderWidth: 1,
    borderColor: "rgba(227,174,61,0.24)"
  },
  contentPillText: {
    color: theme.primary2,
    fontSize: 11,
    fontWeight: "800"
  },
  homeListItem: {
    minHeight: 76,
    borderRadius: 14,
    padding: 8,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: "rgba(255,255,255,0.065)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.055)"
  },
  homeListThumb: {
    width: 88,
    height: 52,
    borderRadius: 10,
    backgroundColor: theme.card
  },
  homeListCopy: {
    flex: 1,
    minWidth: 0
  },
  homeListTitle: {
    color: theme.text,
    fontSize: 14,
    lineHeight: 18,
    fontWeight: "800",
    marginTop: 5
  },
  homeListMeta: {
    color: theme.muted,
    fontSize: 12,
    marginTop: 4
  },
  homeStatus: {
    marginHorizontal: 18,
    marginBottom: 10,
    minHeight: 36,
    borderRadius: 18,
    paddingHorizontal: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "rgba(214,162,74,0.1)",
    borderWidth: 1,
    borderColor: "rgba(214,162,74,0.22)"
  },
  homeStatusText: {
    color: theme.primary2,
    fontSize: 12,
    fontWeight: "700"
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: 74,
    paddingBottom: 150
  },
  splash: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center"
  },
  splashTitle: {
    marginTop: 22,
    color: theme.text,
    fontSize: 34,
    letterSpacing: 8,
    fontWeight: "700"
  },
  splashSubtitle: {
    color: theme.text,
    marginTop: 12,
    fontSize: 15
  },
  splashFooter: {
    position: "absolute",
    bottom: 74,
    color: theme.text,
    fontSize: 12
  },
  logoMark: {
    width: 34,
    height: 34,
    borderRadius: 8,
    overflow: "hidden"
  },
  logoMarkLarge: {
    width: 82,
    height: 82,
    borderRadius: 20
  },
  logoGradient: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center"
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 18
  },
  brandRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10
  },
  brandText: {
    color: theme.text,
    fontSize: 20,
    letterSpacing: 3,
    fontWeight: "700"
  },
  headerActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10
  },
  iconCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: theme.elevated,
    borderWidth: 1,
    borderColor: theme.border
  },
  greeting: {
    color: theme.text,
    fontSize: 24,
    fontWeight: "700"
  },
  subtle: {
    color: theme.muted,
    fontSize: 14,
    marginTop: 2
  },
  searchPill: {
    marginTop: 18,
    height: 44,
    borderRadius: theme.radiusPill,
    paddingHorizontal: 14,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: theme.surface,
    borderWidth: 1,
    borderColor: theme.border
  },
  searchPlaceholder: {
    color: theme.text,
    opacity: 0.82
  },
  searchInputWrap: {
    flex: 1,
    marginTop: 0
  },
  searchInput: {
    flex: 1,
    color: theme.text,
    fontSize: 15,
    paddingVertical: 0
  },
  categoryRow: {
    gap: 10,
    paddingVertical: 18
  },
  categoryChip: {
    height: 38,
    borderRadius: 19,
    paddingHorizontal: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "rgba(255,255,255,0.1)",
    borderWidth: 1,
    borderColor: theme.line
  },
  categoryDot: {
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: "center",
    justifyContent: "center"
  },
  categoryText: {
    color: theme.text,
    fontSize: 12,
    fontWeight: "600"
  },
  sectionTitle: {
    marginTop: 8,
    marginBottom: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between"
  },
  sectionText: {
    color: theme.text,
    fontSize: 18,
    fontWeight: "800"
  },
  sectionAction: {
    color: theme.muted,
    fontSize: 12
  },
  heroRail: {
    gap: 12,
    paddingBottom: 10
  },
  largeCard: {
    width: 286,
    height: 178,
    borderRadius: 14,
    overflow: "hidden",
    backgroundColor: theme.card
  },
  largeCardNarrow: {
    width: 178
  },
  largeCardImage: {
    ...StyleSheet.absoluteFillObject,
    width: "100%",
    height: "100%"
  },
  playBadge: {
    position: "absolute",
    alignSelf: "center",
    top: 62,
    width: 46,
    height: 46,
    borderRadius: 23,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255,255,255,0.22)"
  },
  durationBadge: {
    position: "absolute",
    right: 10,
    bottom: 10,
    zIndex: 2,
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 4,
    backgroundColor: "rgba(0,0,0,0.62)"
  },
  durationCompact: {
    right: 6,
    bottom: 6,
    paddingHorizontal: 6,
    paddingVertical: 3
  },
  durationRaised: {
    bottom: 54
  },
  durationText: {
    color: theme.text,
    fontSize: 11,
    fontWeight: "700"
  },
  cardTextBlock: {
    position: "absolute",
    left: 12,
    right: 12,
    bottom: 12
  },
  videoTitle: {
    color: theme.text,
    fontSize: 14,
    fontWeight: "800"
  },
  videoMeta: {
    color: theme.muted,
    fontSize: 12,
    marginTop: 3
  },
  posterGrid: {
    flexDirection: "row",
    gap: 12
  },
  posterCard: {
    flex: 1
  },
  posterImageWrap: {
    width: "100%",
    aspectRatio: 1,
    borderRadius: 12,
    overflow: "hidden",
    backgroundColor: theme.card
  },
  posterImage: {
    width: "100%",
    height: "100%"
  },
  posterTitle: {
    color: theme.text,
    fontSize: 12,
    fontWeight: "700",
    marginTop: 8,
    minHeight: 32
  },
  searchHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginBottom: 14
  },
  backCircle: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255,255,255,0.08)"
  },
  filterRow: {
    gap: 10,
    paddingBottom: 18
  },
  filterChip: {
    height: 38,
    minWidth: 70,
    paddingHorizontal: 16,
    borderRadius: 19,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "rgba(255,255,255,0.08)",
    borderWidth: 1,
    borderColor: theme.line
  },
  filterChipActive: {
    backgroundColor: theme.primary
  },
  filterText: {
    color: theme.muted,
    fontSize: 12,
    fontWeight: "700"
  },
  filterTextActive: {
    color: "#171209"
  },
  screenTitle: {
    color: theme.text,
    fontSize: 28,
    fontWeight: "900"
  },
  screenTitleSmall: {
    color: theme.text,
    fontSize: 17,
    fontWeight: "800",
    marginTop: 12,
    marginBottom: 12
  },
  inlineBetween: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between"
  },
  clearText: {
    color: theme.primary2,
    fontSize: 12
  },
  searchLine: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    paddingVertical: 11
  },
  searchLineText: {
    color: theme.text,
    fontSize: 15
  },
  resultRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 9
  },
  resultThumbWrap: {
    width: 132,
    height: 78,
    borderRadius: 10,
    overflow: "hidden",
    backgroundColor: theme.card
  },
  resultThumb: {
    width: "100%",
    height: "100%"
  },
  resultCopy: {
    flex: 1,
    minWidth: 0
  },
  resultTitle: {
    color: theme.text,
    fontSize: 14,
    fontWeight: "800"
  },
  inlineIcon: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255,255,255,0.1)"
  },
  detailScreen: {
    flex: 1,
    backgroundColor: theme.bg
  },
  detailScrollContent: {
    paddingBottom: 28
  },
  detailScrollWithMini: {
    paddingBottom: 108
  },
  inlinePlayer: {
    backgroundColor: "#000"
  },
  inlineStage: {
    width: "100%",
    aspectRatio: 16 / 9,
    backgroundColor: "#000",
    overflow: "hidden",
    justifyContent: "center"
  },
  inlinePoster: {
    resizeMode: "cover"
  },
  inlineScrim: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(5,5,6,0.28)"
  },
  inlinePlayHit: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 28,
    gap: 12,
    zIndex: 1
  },
  inlineCenter: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 28,
    gap: 12
  },
  inlinePlayerStatus: {
    color: theme.text,
    fontSize: 14,
    fontWeight: "600",
    textAlign: "center"
  },
  inlineChrome: {
    position: "absolute",
    top: 10,
    left: 10,
    right: 10,
    zIndex: 4,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center"
  },
  inlineTapCatch: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 3
  },
  upNextList: {
    gap: 10,
    marginTop: 8
  },
  formatSheet: {
    backgroundColor: theme.surface,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    paddingHorizontal: 18,
    paddingTop: 10,
    paddingBottom: 28
  },
  sheetTitle: {
    color: theme.text,
    fontSize: 20,
    fontWeight: "800"
  },
  sheetCopy: {
    color: theme.muted,
    fontSize: 13,
    marginTop: 6,
    marginBottom: 16
  },
  sheetRow: {
    minHeight: 64,
    borderRadius: 16,
    paddingHorizontal: 12,
    marginBottom: 8,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: theme.card,
    borderWidth: 1,
    borderColor: theme.border
  },
  sheetClose: {
    height: 46,
    borderRadius: 23,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 8,
    backgroundColor: "rgba(255,255,255,0.08)"
  },
  sheetCloseText: {
    color: theme.text,
    fontSize: 15,
    fontWeight: "700"
  },
  formatSoon: {
    color: theme.muted,
    fontSize: 12,
    fontWeight: "600"
  },
  detailHeroWrap: {
    paddingHorizontal: 16,
    paddingTop: 12
  },
  detailHero: {
    width: "100%",
    aspectRatio: 16 / 9,
    justifyContent: "center",
    overflow: "hidden",
    borderRadius: theme.radiusHero,
    backgroundColor: theme.card
  },
  detailHeroImage: {
    borderRadius: theme.radiusHero
  },
  detailHeroTop: {
    position: "absolute",
    top: 12,
    left: 12,
    right: 12,
    zIndex: 2,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center"
  },
  floatingTop: {
    position: "absolute",
    top: 58,
    left: 18,
    right: 18,
    zIndex: 2,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center"
  },
  heroPlay: {
    alignSelf: "center"
  },
  heroPlayGradient: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: theme.primary
  },
  detailBody: {
    padding: 18,
    paddingBottom: 168
  },
  upNextEnd: {
    color: theme.muted,
    fontSize: 12,
    textAlign: "center",
    marginTop: 8
  },
  detailTitle: {
    color: theme.text,
    fontSize: 22,
    lineHeight: 28,
    fontWeight: "700"
  },
  channelRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginTop: 14
  },
  avatar: {
    width: 42,
    height: 42,
    borderRadius: 21
  },
  channelCopy: {
    flex: 1
  },
  channelName: {
    color: theme.text,
    fontSize: 15,
    fontWeight: "800"
  },
  verified: {
    color: theme.accent,
    fontSize: 10
  },
  primaryActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginTop: 24
  },
  playButton: {
    flex: 1,
    height: 46,
    borderRadius: 23,
    flexDirection: "row",
    gap: 8,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: theme.primary
  },
  playButtonText: {
    color: "#171209",
    fontWeight: "900",
    fontSize: 15
  },
  downloadButton: {
    flex: 1,
    height: 46,
    borderRadius: 23,
    flexDirection: "row",
    gap: 8,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255,255,255,0.11)",
    borderWidth: 1,
    borderColor: theme.line
  },
  downloadButtonText: {
    color: "#fff",
    fontWeight: "800",
    fontSize: 14
  },
  secondaryActions: {
    flexDirection: "row",
    justifyContent: "space-around",
    marginVertical: 18
  },
  roundAction: {
    alignItems: "center",
    gap: 7
  },
  roundActionIcon: {
    width: 46,
    height: 46,
    borderRadius: 23,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255,255,255,0.08)"
  },
  roundActionActive: {
    backgroundColor: "rgba(214,162,74,0.3)"
  },
  roundActionLabel: {
    color: theme.text,
    fontSize: 12
  },
  formatRow: {
    minHeight: 66,
    borderRadius: 14,
    padding: 12,
    marginBottom: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: "rgba(255,255,255,0.08)",
    borderWidth: 1,
    borderColor: theme.line
  },
  formatHint: {
    color: theme.muted,
    fontSize: 12,
    lineHeight: 17,
    marginTop: -4,
    marginBottom: 10
  },
  formatIcon: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.45)"
  },
  downloadIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255,255,255,0.13)"
  },
  playerSafe: {
    flex: 1,
    backgroundColor: "#000"
  },
  fullPlayer: {
    flex: 1,
    justifyContent: "center",
    backgroundColor: "#000"
  },
  playerError: {
    ...StyleSheet.absoluteFillObject,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 28
  },
  playerErrorText: {
    color: "#fff",
    fontSize: 15,
    textAlign: "center"
  },
  seekCluster: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-around",
    paddingHorizontal: 42
  },
  pauseButton: {
    width: 92,
    height: 92,
    borderRadius: 46,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(0,0,0,0.34)"
  },
  seekButton: {
    width: 58,
    height: 58,
    borderRadius: 29,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(0,0,0,0.22)"
  },
  seekText: {
    color: "#fff",
    fontWeight: "900"
  },
  playerBottom: {
    position: "absolute",
    left: 20,
    right: 20,
    bottom: 38
  },
  timeRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center"
  },
  timeText: {
    color: theme.text,
    fontSize: 12,
    fontWeight: "700"
  },
  progressTrack: {
    height: 6,
    borderRadius: 3,
    overflow: "hidden",
    backgroundColor: "rgba(255,255,255,0.19)",
    marginVertical: 9
  },
  progressSlim: {
    height: 2,
    marginVertical: 6
  },
  progressFill: {
    height: "100%",
    borderRadius: 3
  },
  playerTitle: {
    color: theme.text,
    fontSize: 18,
    fontWeight: "900",
    marginTop: 14
  },
  playerControls: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginTop: 22
  },
  controlPill: {
    minWidth: 56,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255,255,255,0.12)",
    paddingHorizontal: 14
  },
  controlText: {
    color: "#fff",
    fontWeight: "800",
    fontSize: 12
  },
  audioScreen: {
    flex: 1,
    paddingHorizontal: 24,
    alignItems: "center"
  },
  albumArt: {
    width: 184,
    height: 184,
    borderRadius: 18,
    marginTop: 94,
    backgroundColor: theme.card
  },
  audioTitle: {
    color: theme.text,
    fontSize: 22,
    fontWeight: "900",
    marginTop: 24,
    textAlign: "center"
  },
  audioArtist: {
    color: theme.muted,
    marginTop: 6,
    fontSize: 14
  },
  audioProgress: {
    width: "100%",
    marginTop: 32
  },
  audioControls: {
    width: "100%",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 26
  },
  audioMainButton: {
    width: 62,
    height: 62,
    borderRadius: 31,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: theme.primary
  },
  upNext: {
    width: "100%",
    marginTop: 34,
    borderRadius: 16,
    padding: 14,
    backgroundColor: "rgba(255,255,255,0.08)"
  },
  upNextLabel: {
    color: theme.text,
    fontSize: 13,
    fontWeight: "800",
    marginBottom: 10
  },
  plainScreen: {
    flex: 1,
    backgroundColor: theme.bg
  },
  storageCard: {
    padding: 14,
    borderRadius: 14,
    backgroundColor: "rgba(255,255,255,0.08)",
    borderWidth: 1,
    borderColor: theme.line
  },
  storageLabel: {
    color: theme.text,
    fontSize: 13,
    fontWeight: "800"
  },
  downloadCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 12,
    marginBottom: 10,
    borderRadius: 14,
    backgroundColor: theme.card
  },
  downloadThumb: {
    width: 66,
    height: 66,
    borderRadius: 10
  },
  downloadCopy: {
    flex: 1
  },
  pauseMini: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255,255,255,0.12)"
  },
  cancelMini: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255,255,255,0.08)"
  },
  failedText: {
    color: "#F87171"
  },
  resultMini: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    minHeight: 58
  },
  resultMiniThumb: {
    width: 52,
    height: 52,
    borderRadius: 9
  },
  completedText: {
    color: "#22C55E",
    fontSize: 12,
    marginTop: 3
  },
  profileCard: {
    flexDirection: "row",
    gap: 12,
    alignItems: "center",
    padding: 14,
    borderRadius: 16,
    backgroundColor: "rgba(255,255,255,0.08)",
    borderWidth: 1,
    borderColor: theme.line
  },
  libraryGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 12,
    marginTop: 14
  },
  libraryTile: {
    width: "47.8%",
    borderRadius: 14,
    padding: 14,
    backgroundColor: theme.card
  },
  libraryValue: {
    color: theme.text,
    fontSize: 22,
    fontWeight: "900",
    marginTop: 10
  },
  emptyState: {
    alignItems: "center",
    padding: 22,
    borderRadius: 16,
    backgroundColor: "rgba(255,255,255,0.06)",
    borderWidth: 1,
    borderColor: theme.line
  },
  emptyTitle: {
    color: theme.text,
    fontSize: 15,
    fontWeight: "900",
    marginTop: 10
  },
  emptyCopy: {
    color: theme.muted,
    fontSize: 12,
    marginTop: 4,
    textAlign: "center"
  },
  inlineStatus: {
    minHeight: 36,
    borderRadius: 18,
    paddingHorizontal: 12,
    marginBottom: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "rgba(214,162,74,0.1)",
    borderWidth: 1,
    borderColor: "rgba(214,162,74,0.22)"
  },
  inlineStatusText: {
    flex: 1,
    color: theme.primary2,
    fontSize: 12,
    fontWeight: "700"
  },
  settingsList: {
    marginTop: 16,
    borderRadius: 18,
    overflow: "hidden",
    backgroundColor: "rgba(255,255,255,0.065)",
    borderWidth: 1,
    borderColor: theme.line
  },
  settingsRow: {
    minHeight: 58,
    paddingHorizontal: 16,
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    borderBottomWidth: 1,
    borderBottomColor: "rgba(255,255,255,0.06)"
  },
  settingsLabel: {
    flex: 1,
    color: theme.text,
    fontSize: 15,
    fontWeight: "800"
  },
  settingsValue: {
    color: theme.muted,
    fontSize: 13
  },
  libraryRow: {
    flexDirection: "row",
    gap: 12,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: "rgba(255,255,255,0.06)"
  },
  libraryThumb: {
    width: 92,
    height: 62,
    borderRadius: 10
  },
  rowActions: {
    flexDirection: "row",
    gap: 10,
    marginTop: 8
  },
  rowActionButton: {
    minHeight: 30,
    paddingHorizontal: 10,
    borderRadius: 15,
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: "rgba(255,255,255,0.08)"
  },
  rowActionText: {
    color: "#fff",
    fontSize: 12,
    fontWeight: "800"
  },
  tabBar: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    height: 62,
    paddingHorizontal: 10,
    paddingTop: 8,
    flexDirection: "row",
    justifyContent: "space-between",
    backgroundColor: theme.bg,
    borderTopWidth: 1,
    borderTopColor: theme.border
  },
  tabButton: {
    flex: 1,
    alignItems: "center",
    gap: 3
  },
  tabLabel: {
    color: theme.textMuted,
    fontSize: 9,
    fontWeight: "600"
  },
  tabLabelActive: {
    color: theme.primary2
  },
  miniWrap: {
    position: "absolute",
    left: 18,
    right: 18,
    bottom: 82
  },
  miniPlayer: {
    height: 56,
    borderRadius: 18,
    padding: 9,
    overflow: "hidden",
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderWidth: 1,
    borderColor: "rgba(227,174,61,0.56)"
  },
  miniThumb: {
    width: 44,
    height: 44,
    borderRadius: 11
  },
  miniCopy: {
    flex: 1,
    minWidth: 0
  },
  miniTitle: {
    color: theme.text,
    fontSize: 12,
    fontWeight: "900"
  },
  miniPause: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255,255,255,0.12)"
  },
  sheetBackdrop: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: "flex-end",
    backgroundColor: "rgba(0,0,0,0.48)"
  },
  actionSheet: {
    margin: 16,
    borderRadius: 24,
    overflow: "hidden",
    padding: 16,
    borderWidth: 1,
    borderColor: theme.line
  },
  sheetHandle: {
    alignSelf: "center",
    width: 46,
    height: 4,
    borderRadius: 2,
    backgroundColor: "rgba(255,255,255,0.32)",
    marginBottom: 14
  },
  sheetAction: {
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    borderTopWidth: 1,
    borderTopColor: "rgba(255,255,255,0.08)"
  },
  sheetActionText: {
    flex: 1,
    color: theme.text,
    fontSize: 14,
    fontWeight: "700"
  },
  cancelButton: {
    height: 52,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(227,174,61,0.24)",
    marginTop: 12
  },
  cancelText: {
    color: "#fff",
    fontSize: 15,
    fontWeight: "900"
  }
});
