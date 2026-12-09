import { StatusBar } from "expo-status-bar";
import { BlurView } from "expo-blur";
import { LinearGradient } from "expo-linear-gradient";
import { Ionicons } from "@expo/vector-icons";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Animated,
  Alert,
  BackHandler,
  Clipboard,
  Image,
  ImageBackground,
  Linking,
  PanResponder,
  Pressable,
  Share,
  ScrollView,
  StyleProp,
  StyleSheet,
  Text,
  TextInput,
  View,
  ViewStyle,
  useWindowDimensions
} from "react-native";
import { SafeAreaProvider, SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { CategoryPill } from "./src/components/CategoryPill";
import { HeroMediaCard } from "./src/components/HeroMediaCard";
import { GlassIconButton } from "./src/components/GlassIconButton";
import { IconButton } from "./src/components/IconButton";
import { MediaRow } from "./src/components/MediaRow";
import { MiniPlayerBar } from "./src/components/MiniPlayerBar";
import { AdSlot } from "./src/ads/AdSlot";
import { ADS_ENABLED } from "./src/ads/config";
import { DOWNLOADS_ENABLED, NOVA_PRIVACY_POLICY_URL } from "./src/config";
import { PlayerGlassButton } from "./src/components/PlayerGlassButton";
import { YouTubeEmbed, YouTubeEmbedHandle } from "./src/components/YouTubeEmbed";
import { AudioPlayer, AudioStatus, createAudioPlayer, setAudioModeAsync } from "expo-audio";
import { createVideoPlayer, isPictureInPictureSupported, VideoPlayer, VideoView } from "expo-video";
import { PLAYER_STATES } from "react-native-youtube-iframe";
import { fetchSuggestions, fetchTrending, fetchVideoDetails, isYouTubeQuotaError, NovaApiItem, NovaCategory, searchVideos } from "./src/services/novaApi";
import { clearAudioSession, readAudioSession, writeAudioSession } from "./src/services/playbackStore";
import { theme } from "./src/theme";

type TabKey = "home" | "library" | "settings";
type Screen = "tabs" | "search" | "details" | "videoPlayer" | "audioPlayer";
type PlaybackMode = "none" | "video" | "audio";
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
  source?: "mock" | "youtube-data-api-v3";
  sourceType?: "youtube" | "rss-podcast" | "open-media" | "local" | "unknown";
  url?: string;
  audioUrl?: string;
  streamUrl?: string;
  playbackKind?: "video" | "audio";
  streamHeaders?: Record<string, string>;
  localFileUri?: string;
  localFileType?: "video" | "audio";
};

function useEdgeBackPanHandlers(onBack: () => void) {
  return useMemo(() => PanResponder.create({
    onMoveShouldSetPanResponder: (_event, gesture) => (
      gesture.x0 <= 28 && gesture.dx > 12 && Math.abs(gesture.dx) > Math.abs(gesture.dy) * 1.25
    ),
    onPanResponderRelease: (_event, gesture) => {
      if (gesture.dx >= 80 && Math.abs(gesture.dx) > Math.abs(gesture.dy) * 1.25) onBack();
    }
  }).panHandlers, [onBack]);
}

function VideoMiniWindow({ visible, interactive, hiddenStyle, children }: { visible: boolean; interactive: boolean; hiddenStyle: StyleProp<ViewStyle>; children: React.ReactNode }) {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const miniWidth = Math.round(width * 0.6);
  const miniHeight = Math.round(miniWidth * 9 / 16);
  const minLeft = 12;
  const maxLeft = Math.max(minLeft, width - miniWidth - 12);
  const minTop = insets.top + 12;
  const maxTop = Math.max(minTop, height - insets.bottom - 62 - 12 - miniHeight);
  const corners = {
    topLeft: { x: minLeft, y: minTop },
    topRight: { x: maxLeft, y: minTop },
    bottomLeft: { x: minLeft, y: maxTop },
    bottomRight: { x: maxLeft, y: maxTop }
  };
  const initialPosition = corners.bottomRight;
  const [position] = useState(() => new Animated.ValueXY(initialPosition));
  const positionRef = useRef(initialPosition);
  const cornerRef = useRef<keyof typeof corners>("bottomRight");
  const dragStartRef = useRef(initialPosition);
  const dimensionsRef = useRef({ minLeft, maxLeft, minTop, maxTop, corners });
  const visibleRef = useRef(visible);
  const [panHandlers, setPanHandlers] = useState<ReturnType<typeof PanResponder.create>["panHandlers"] | null>(null);

  useEffect(() => {
    const nextCorners = {
      topLeft: { x: minLeft, y: minTop },
      topRight: { x: maxLeft, y: minTop },
      bottomLeft: { x: minLeft, y: maxTop },
      bottomRight: { x: maxLeft, y: maxTop }
    };
    dimensionsRef.current = { minLeft, maxLeft, minTop, maxTop, corners: nextCorners };
    const target = nextCorners[cornerRef.current];
    positionRef.current = target;
    position.setValue(target);
  }, [minLeft, maxLeft, minTop, maxTop, position]);

  useEffect(() => {
    visibleRef.current = visible;
  }, [visible]);

  useEffect(() => {
    const shouldDrag = (_event: unknown, gesture: { dx: number; dy: number }) =>
      visibleRef.current && (Math.abs(gesture.dx) > 4 || Math.abs(gesture.dy) > 4);
    const responder = PanResponder.create({
      onMoveShouldSetPanResponder: shouldDrag,
      onMoveShouldSetPanResponderCapture: shouldDrag,
      onPanResponderGrant: () => {
        dragStartRef.current = positionRef.current;
      },
      onPanResponderMove: (_event, gesture) => {
        const { minLeft: leftMin, maxLeft: leftMax, minTop: topMin, maxTop: topMax } = dimensionsRef.current;
        const next = {
          x: Math.max(leftMin, Math.min(leftMax, dragStartRef.current.x + gesture.dx)),
          y: Math.max(topMin, Math.min(topMax, dragStartRef.current.y + gesture.dy))
        };
        positionRef.current = next;
        position.setValue(next);
      },
      onPanResponderRelease: () => {
        const nearest = (Object.entries(dimensionsRef.current.corners) as Array<[keyof typeof corners, { x: number; y: number }]>)
          .map(([key, point]) => ({ key, point, distance: (point.x - positionRef.current.x) ** 2 + (point.y - positionRef.current.y) ** 2 }))
          .sort((a, b) => a.distance - b.distance)[0];
        if (!nearest) return;
        positionRef.current = nearest.point;
        cornerRef.current = nearest.key;
        Animated.spring(position, {
          toValue: nearest.point,
          useNativeDriver: false,
          damping: 20,
          stiffness: 220,
          mass: 0.8
        }).start();
      },
      onPanResponderTerminate: () => {
        const nearest = (Object.entries(dimensionsRef.current.corners) as Array<[keyof typeof corners, { x: number; y: number }]>)
          .map(([key, point]) => ({ key, point, distance: (point.x - positionRef.current.x) ** 2 + (point.y - positionRef.current.y) ** 2 }))
          .sort((a, b) => a.distance - b.distance)[0];
        if (!nearest) return;
        positionRef.current = nearest.point;
        cornerRef.current = nearest.key;
        Animated.spring(position, {
          toValue: nearest.point,
          useNativeDriver: false,
          damping: 20,
          stiffness: 220,
          mass: 0.8
        }).start();
      }
    });
    setPanHandlers(responder.panHandlers);
  }, [position]);

  return (
    <Animated.View
      pointerEvents={visible || interactive ? "auto" : "none"}
      style={visible
        ? [styles.videoMiniWindow, { width: miniWidth, height: miniHeight, transform: position.getTranslateTransform() }]
        : hiddenStyle}
      {...(visible && panHandlers ? panHandlers : {})}
    >
      {children}
    </Animated.View>
  );
}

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

const PLAYBACK_FAIL_TEXT = "This video could not be played. Try another result.";
const AUDIO_FAIL_TEXT = "Audio playback is not available for this video.";

function logPlayer(event: string, extra?: Record<string, unknown>) {
  if (extra) console.log(`[NOVA][player] ${event}`, extra);
  else console.log(`[NOVA][player] ${event}`);
}

function waitForAudioPlayerReady(player: AudioPlayer, timeoutMs = 15000) {
  if (player.currentStatus.isLoaded) return Promise.resolve(true);
  return new Promise<boolean>((resolve) => {
    let settled = false;
    const finish = (ready: boolean) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      subscription.remove();
      resolve(ready);
    };
    const subscription = player.addListener("playbackStatusUpdate", (status) => {
      if (status.isLoaded) finish(true);
      else if (status.error) finish(false);
    });
    const timer = setTimeout(() => finish(false), timeoutMs);
  });
}

function useInlineStream(video: Video, player: VideoPlayer) {
  const [streamError, setStreamError] = useState<string | null>(null);
  const [buffering, setBuffering] = useState(false);

  useEffect(() => {
    setStreamError(null);
    setBuffering(Boolean(video.localFileUri && video.localFileType === "video"));
    if (!video.localFileUri || video.localFileType !== "video") {
      player.pause();
      player.replaceAsync(null).catch(() => undefined);
      return;
    }

    let cancelled = false;
    player.replaceAsync({ uri: video.localFileUri }).then(() => {
      if (!cancelled) player.play();
    }).catch((error) => {
      if (!cancelled) setStreamError(PLAYBACK_FAIL_TEXT);
      logPlayer("local video load failed", { id: video.id, error: String(error) });
    });
    return () => { cancelled = true; };
  }, [player, video.id, video.localFileUri, video.localFileType]);

  useEffect(() => {
    const statusSub = player.addListener("statusChange", ({ status, error }) => {
      if (status === "loading") setBuffering(true);
      if (status === "readyToPlay") setBuffering(false);
      if (status === "error") {
        setStreamError(PLAYBACK_FAIL_TEXT);
        logPlayer("local video playback failed", { id: video.id, error: error?.message });
      }
    });
    const playingSub = player.addListener("playingChange", ({ isPlaying }) => {
      if (isPlaying) setBuffering(false);
    });
    return () => { statusSub.remove(); playingSub.remove(); };
  }, [player, video.id]);

  const onStatus = useCallback(() => ({
    playing: Boolean(player.playing),
    buffering: player.status === "loading" || buffering,
    ended: false,
    positionMillis: Math.round((player.currentTime || 0) * 1000),
    durationMillis: Math.round((player.duration || 0) * 1000)
  }), [player, buffering]);

  return { streamError, buffering, onStatus };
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
  const thumbnail = item.thumbnail || videos[0].thumb;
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
    description: item.description || "Metadata loaded from the YouTube Data API.",
    category: item.category,
    source: item.source,
    sourceType: item.provider,
    url: item.url
  };
}

function youtubeIdForVideo(video: Video) {
  if (video.sourceType === "youtube" || video.source === "youtube-data-api-v3") {
    if (/^[A-Za-z0-9_-]{11}$/.test(video.id)) return video.id;
  }
  if (!video.url) return null;
  try {
    const parsed = new URL(video.url);
    const host = parsed.hostname.toLowerCase();
    if (["youtube.com", "www.youtube.com", "m.youtube.com", "music.youtube.com"].includes(host)) {
      const id = parsed.searchParams.get("v");
      return id && /^[A-Za-z0-9_-]{11}$/.test(id) ? id : null;
    }
    if (["youtu.be", "www.youtu.be"].includes(host)) {
      const id = parsed.pathname.split("/").filter(Boolean)[0];
      return id && /^[A-Za-z0-9_-]{11}$/.test(id) ? id : null;
    }
  } catch {
    return null;
  }
  return null;
}

function publicMeta(...parts: Array<string | undefined>) {
  return parts
    .map((part) => String(part || "").trim())
    .filter(Boolean)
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
  const [favorites, setFavorites] = useState<string[]>(["chill"]);
  const [history, setHistory] = useState<string[]>(["weeknd", "chill", "tutorial"]);
  const [recentTerms, setRecentTerms] = useState(recentSearches);
  const [miniPlayerTrack, setMiniPlayerTrack] = useState<Video | null>(null);
  const miniPlayerTrackRef = useRef<Video | null>(null);
  const [playbackMode, setPlaybackMode] = useState<PlaybackMode>("none");
  const [youtubePlaying, setYoutubePlaying] = useState(false);
  const [pipActive, setPipActive] = useState(false);
  const pipActiveRef = useRef(false);
  const [videoMiniActive, setVideoMiniActive] = useState(false);
  const [audioProgress, setAudioProgress] = useState(0);
  const [audioPositionMillis, setAudioPositionMillis] = useState(0);
  const [audioDurationMillis, setAudioDurationMillis] = useState(0);
  const [currentPlaybackPositionMillis, setCurrentPlaybackPositionMillis] = useState(0);
  const playbackModeRef = useRef<PlaybackMode>("none");
  const currentPlaybackPositionRef = useRef(0);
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
  const [apiQuotaExceeded, setApiQuotaExceeded] = useState(false);
  const [playbackResolving, setPlaybackResolving] = useState(false);
  const [playbackError, setPlaybackError] = useState<string | null>(null);
  const [upNext, setUpNext] = useState<Video[]>([]);
  const [upNextLoading, setUpNextLoading] = useState(false);
  const [upNextLoadingMore, setUpNextLoadingMore] = useState(false);
  const [upNextHasMore, setUpNextHasMore] = useState(true);
  const [upNextPageToken, setUpNextPageToken] = useState<string | undefined>(undefined);
  const upNextRequest = useRef(false);
  const [audioError, setAudioError] = useState<string | null>(null);
  const [miniAudioPlaying, setMiniAudioPlaying] = useState(false);
  const soundRef = useRef<AudioPlayer | null>(null);
  const lastAudioPersistedAtRef = useRef(0);
  const [inlineVideoPlayer] = useState(() => {
    const player = createVideoPlayer(null);
    player.timeUpdateEventInterval = 0.25;
    player.staysActiveInBackground = true;
    return player;
  });
  useEffect(() => {
    miniPlayerTrackRef.current = miniPlayerTrack;
  }, [miniPlayerTrack]);

  useEffect(() => {
    return () => {
      soundRef.current?.clearLockScreenControls();
      soundRef.current?.remove();
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    readAudioSession<Video>().then((session) => {
      if (cancelled || !session?.track) return;
      const allowedAudio = (session.track.localFileType === "audio" && Boolean(session.track.localFileUri))
        || (session.track.sourceType === "rss-podcast" && Boolean(session.track.audioUrl));
      if (youtubeIdForVideo(session.track) || !allowedAudio) {
        void clearAudioSession().catch(() => undefined);
        return;
      }
      currentPlaybackPositionRef.current = Math.max(0, session.positionMillis || 0);
      setCurrentPlaybackPositionMillis(currentPlaybackPositionRef.current);
      setAudioPositionMillis(currentPlaybackPositionRef.current);
      setAudioDurationMillis(Math.max(0, session.durationMillis || 0));
      setAudioProgress(session.durationMillis > 0 ? Math.min(1, session.positionMillis / session.durationMillis) : 0);
      setMiniPlayerTrack(session.track);
      playbackModeRef.current = "audio";
      setPlaybackMode("audio");
    }).catch(() => undefined);
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    if (playbackMode !== "audio" || !miniPlayerTrack) return;
    const track = { ...miniPlayerTrack, streamUrl: undefined, streamHeaders: undefined, playbackKind: undefined };
    const timer = setInterval(() => {
      void writeAudioSession({
        track,
        positionMillis: currentPlaybackPositionRef.current,
        durationMillis: audioDurationMillis
      }).catch((error) => logPlayer("audio session save failed", { error: String(error) }));
    }, 1500);
    return () => clearInterval(timer);
  }, [playbackMode, miniPlayerTrack, audioDurationMillis]);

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
        setApiQuotaExceeded(false);
        const mapped = items.map(apiItemToVideo).filter((item) => item.thumb);
        setHomeItems(mapped.length ? mapped : fallbackVideosFor(homeCategory));
        setHomeOffline(mapped.length === 0);
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        if (isYouTubeQuotaError(error)) setApiQuotaExceeded(true);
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
      searchVideos(clean, HOME_REGION)
        .then((items) => {
          if (cancelled) return;
          setApiQuotaExceeded(false);
          const mapped = items.map(apiItemToVideo).filter((item) => item.thumb);
          setSearchItems(mapped);
          setSearchOffline(false);
        })
        .catch((error: unknown) => {
          if (cancelled) return;
          if (isYouTubeQuotaError(error)) setApiQuotaExceeded(true);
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
    setUpNextPageToken(undefined);
    setUpNextHasMore(true);
    setUpNextLoading(true);
    setUpNextLoadingMore(false);
    fetchSuggestions({
      id: selectedVideo.id,
      region: HOME_REGION,
      limit: 10
    })
      .then((result) => {
        if (cancelled) return;
        setApiQuotaExceeded(false);
        const mapped = result.items.map(apiItemToVideo).filter((item) => item.id !== selectedVideo.id && item.thumb);
        setUpNext(mapped.length ? mapped : fallbackVideosFor(selectedVideo.category || "trending").filter((item) => item.id !== selectedVideo.id));
        setUpNextPageToken(result.nextPageToken);
        setUpNextHasMore(mapped.length > 0 && Boolean(result.nextPageToken));
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        if (isYouTubeQuotaError(error)) setApiQuotaExceeded(true);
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
      region: HOME_REGION,
      limit: 10,
      pageToken: upNextPageToken
    })
      .then((result) => {
        const incoming = result.items.map(apiItemToVideo).filter((item) => item.id !== selectedVideo.id && item.thumb);
        setUpNextPageToken(result.nextPageToken);
        setUpNext((current) => {
          const seen = new Set(current.map((item) => item.id));
          const extra = incoming.filter((item) => !seen.has(item.id));
          return extra.length ? [...current, ...extra] : current;
        });
        setUpNextHasMore(result.items.length > 0 && Boolean(result.nextPageToken));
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

  const setPlaybackModeNow = (mode: PlaybackMode) => {
    playbackModeRef.current = mode;
    setPlaybackMode(mode);
  };

  const updateSharedPlaybackPosition = (positionMillis: number) => {
    const nextPosition = Math.max(0, Math.round(positionMillis));
    currentPlaybackPositionRef.current = nextPosition;
    setCurrentPlaybackPositionMillis(nextPosition);
  };

  const resetAudioProgress = () => {
    setAudioProgress(0);
    setAudioPositionMillis(0);
    setAudioDurationMillis(0);
  };

  const applyAudioStatus = (status: AudioStatus) => {
    if (playbackModeRef.current !== "audio") return;
    if (!status.isLoaded) {
      setMiniAudioPlaying(false);
      return;
    }
    const duration = Math.round((status.duration || 0) * 1000);
    const position = Math.round((status.currentTime || 0) * 1000);
    setAudioPositionMillis(position);
    setAudioDurationMillis(duration);
    updateSharedPlaybackPosition(position);
    if (miniPlayerTrackRef.current && Date.now() - lastAudioPersistedAtRef.current >= 2500) {
      lastAudioPersistedAtRef.current = Date.now();
      const track = { ...miniPlayerTrackRef.current, streamUrl: undefined, streamHeaders: undefined, playbackKind: undefined };
      void writeAudioSession({ track, positionMillis: position, durationMillis: duration }).catch(() => undefined);
    }
    if (status.didJustFinish) {
      setAudioProgress(1);
      setMiniAudioPlaying(false);
      soundRef.current?.clearLockScreenControls();
      return;
    }
    setMiniAudioPlaying(Boolean(status.playing));
    setAudioProgress(duration > 0 ? Math.min(1, Math.max(0, position / duration)) : 0);
  };

  const stopVideoSession = () => {
    setYoutubePlaying(false);
    inlineVideoPlayer.pause();
    inlineVideoPlayer.replaceAsync(null).catch(() => undefined);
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
    soundRef.current?.clearLockScreenControls();
    soundRef.current?.remove();
    soundRef.current = null;
    setMiniAudioPlaying(false);
    resetAudioProgress();
  };

  const hideMiniPlayer = () => {
    unloadAudio();
    setMiniPlayerTrack(null);
    void clearAudioSession().catch(() => undefined);
  };

  const leaveDetails = () => {
    setScreen("tabs");
  };

  const updatePipActive = (active: boolean) => {
    pipActiveRef.current = active;
    setPipActive(active);
  };

  const fallBackToVideoMiniPlayer = () => {
    updatePipActive(false);
    setVideoMiniActive(true);
    setScreen("tabs");
  };

  const openVideoMiniPlayer = () => {
    setVideoMiniActive(false);
    updatePipActive(false);
    setScreen("details");
  };

  const closeVideoMiniPlayer = () => {
    setVideoMiniActive(false);
    updatePipActive(false);
    setPlaybackModeNow("none");
    stopVideoSession();
  };

  const openDetails = (video: Video) => {
    setVideoMiniActive(false);
    setYoutubePlaying(false);
    videoRequestRef.current += 1;
    audioRequestRef.current += 1;
    setPlaybackModeNow("none");
    hideMiniPlayer();
    setPlaybackResolving(false);
    setPlaybackError(null);
    updateSharedPlaybackPosition(0);
    setSelectedVideo({
      ...video,
      streamUrl: video.localFileUri,
      streamHeaders: undefined,
      playbackKind: video.localFileType
    });
    setAudioError(null);
    setHistory((items) => [video.id, ...items.filter((id) => id !== video.id)].slice(0, 12));
    setScreen("details");
    const lookupId = video.localFileUri ? "" : youtubeIdForVideo(video) || "";
    if (!lookupId) {
      setDetailsLoading(false);
      return;
    }
    setDetailsLoading(true);

    fetchVideoDetails(lookupId)
      .then((item) => {
        setApiQuotaExceeded(false);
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
      .catch((error: unknown) => {
        if (isYouTubeQuotaError(error)) setApiQuotaExceeded(true);
        setSelectedVideo((current) => current);
      })
      .finally(() => setDetailsLoading(false));
  };

  const playVideo = (video = selectedVideo) => {
    openDetails(video);
    startPlayback(video);
  };

  const startPlayback = (video = selectedVideo, resumePositionMillis = currentPlaybackPositionRef.current) => {
    setVideoMiniActive(false);
    const youtubeId = youtubeIdForVideo(video);
    if (youtubeId) {
      hideMiniPlayer();
      updateSharedPlaybackPosition(resumePositionMillis);
      setPlaybackModeNow("video");
      setYoutubePlaying(true);
      videoRequestRef.current += 1;
      audioRequestRef.current += 1;
      setPlaybackResolving(false);
      setPlaybackError(null);
      setSelectedVideo({ ...video, id: youtubeId, sourceType: "youtube", streamUrl: undefined, streamHeaders: undefined, playbackKind: undefined });
      return;
    }
    if (video.localFileUri && video.localFileType === "video") {
      hideMiniPlayer();
      updateSharedPlaybackPosition(resumePositionMillis);
      setPlaybackModeNow("video");
      setYoutubePlaying(false);
      audioRequestRef.current += 1;
      setPlaybackResolving(false);
      setPlaybackError(null);
      setSelectedVideo({ ...video, sourceType: "local", streamUrl: video.localFileUri, playbackKind: "video", streamHeaders: undefined });
      return;
    }
    hideMiniPlayer();
    setYoutubePlaying(false);
    setPlaybackModeNow("none");
    setPlaybackResolving(false);
    setPlaybackError(PLAYBACK_FAIL_TEXT);
  };

  const toggleMiniAudio = () => {
    const sound = soundRef.current;
    if (playbackModeRef.current !== "audio") return;
    if (!sound && miniPlayerTrackRef.current) {
      void playAudio(miniPlayerTrackRef.current);
      return;
    }
    if (!sound) return;
    const status = sound.currentStatus;
      if (!status.isLoaded) return;
      if (status.playing) {
        sound.pause();
        return;
      }
      const finished = status.didJustFinish || (
        Boolean(status.duration) &&
        status.currentTime >= (status.duration || 0) - 0.2
      );
      if (finished) {
        sound.seekTo(0).then(() => sound.play()).catch(() => undefined);
        return;
      }
      sound.play();
  };

  const playAudio = async (video = selectedVideo) => {
    setVideoMiniActive(false);
    const audioUri = video.localFileType === "audio"
      ? video.localFileUri
      : video.sourceType === "rss-podcast"
        ? video.audioUrl
        : undefined;
    if (!audioUri) {
      setAudioError(AUDIO_FAIL_TEXT);
      return;
    }

    let resumePositionMillis = currentPlaybackPositionRef.current;
    try {
      if (video.localFileType === "video") {
        resumePositionMillis = Math.round(inlineVideoPlayer.currentTime * 1000) || resumePositionMillis;
      }
    } catch {
      // Use the latest position reported by the active player.
    }
    updateSharedPlaybackPosition(resumePositionMillis);
    setPlaybackModeNow("audio");
    const requestId = ++audioRequestRef.current;
    videoRequestRef.current += 1;
    stopVideoSession();
    unloadAudio();
    setAudioError(null);
    setMiniPlayerTrack(video);
    const isLocalAudioFile = video.localFileType === "audio" && Boolean(video.localFileUri);
    setAudioModeAsync({
      playsInSilentMode: true,
      shouldPlayInBackground: isLocalAudioFile,
      interruptionMode: "doNotMix"
    }).catch(() => undefined);

    try {
      let sound = createAudioPlayer({ uri: audioUri }, { updateInterval: 250 });
      if (!(await waitForAudioPlayerReady(sound))) {
        sound.remove();
        throw new Error(AUDIO_FAIL_TEXT);
      }
      if (playbackModeRef.current !== "audio" || requestId !== audioRequestRef.current) {
        sound.remove();
        return;
      }
      soundRef.current = sound;
      sound.addListener("playbackStatusUpdate", applyAudioStatus);
      sound.setActiveForLockScreen(true, {
        title: video.title,
        artist: video.channel,
        albumTitle: "NOVA",
        artworkUrl: video.thumb
      }, {
        showSeekForward: true,
        showSeekBackward: true,
        showNextTrack: false,
        showPreviousTrack: false,
        seekForwardIntervalSeconds: 30,
        seekBackwardIntervalSeconds: 30
      });
      if (resumePositionMillis > 0) {
        await sound.seekTo(resumePositionMillis / 1000).catch((error) => {
          logPlayer("audio resume seek failed", { id: video.id, error: String(error) });
        });
      }
      sound.play();
      setMiniAudioPlaying(true);
      void writeAudioSession({
        track: video,
        positionMillis: resumePositionMillis,
        durationMillis: Math.round((sound.currentStatus.duration || 0) * 1000)
      }).catch(() => undefined);
    } catch (error) {
      if (playbackModeRef.current !== "audio" || requestId !== audioRequestRef.current) return;
      hideMiniPlayer();
      setPlaybackModeNow("none");
      setAudioError(error instanceof Error ? error.message : AUDIO_FAIL_TEXT);
    }
  };

  const returnToVideoFromMiniPlayer = async () => {
    const track = miniPlayerTrack;
    if (!track) return;
    if (track.sourceType === "rss-podcast" || track.localFileType === "audio") {
      setSelectedVideo(track);
      setScreen("details");
      return;
    }

    let resumePositionMillis = currentPlaybackPositionRef.current;
    try {
      if (soundRef.current) resumePositionMillis = Math.round(soundRef.current.currentTime * 1000) || resumePositionMillis;
    } catch {
      // Continue with the most recent shared position.
    }
    updateSharedPlaybackPosition(resumePositionMillis);
    audioRequestRef.current += 1;
    unloadAudio();
    setMiniPlayerTrack(null);
    void clearAudioSession().catch(() => undefined);
    setSelectedVideo({
      ...track,
      streamUrl: undefined,
      streamHeaders: undefined,
      playbackKind: undefined
    });
    setHistory((items) => [track.id, ...items.filter((id) => id !== track.id)].slice(0, 12));
    setScreen("details");
    startPlayback(track, resumePositionMillis);
  };

  const toggleFavorite = (video = selectedVideo) => {
    setFavorites((items) => (items.includes(video.id) ? items.filter((id) => id !== video.id) : [video.id, ...items]));
  };

  const getVideoLink = (video: Video) => {
    if (video.url) return video.url;
    const id = youtubeIdForVideo(video);
    return id ? `https://www.youtube.com/watch?v=${encodeURIComponent(id)}` : null;
  };

  const shareVideo = async (video: Video) => {
    const url = getVideoLink(video);
    if (!url) {
      Alert.alert("Link unavailable", "There is no shareable link for this item.");
      return;
    }
    try {
      await Share.share({ title: video.title, message: `${video.title}\n${url}`, url });
    } catch {
      Alert.alert("Could not share", "Please try again.");
    }
  };

  const copyVideoLink = (video: Video) => {
    const url = getVideoLink(video);
    if (!url) {
      Alert.alert("Link unavailable", "There is no link to copy for this item.");
      return;
    }
    try {
      Clipboard.setString(url);
      setShowActions(false);
      Alert.alert("Link copied", "The video link was copied to the clipboard.");
    } catch {
      Alert.alert("Could not copy link", "Please try again.");
    }
  };

  const miniAudioProgress = audioDurationMillis > 0
    ? Math.min(1, Math.max(0, audioPositionMillis / audioDurationMillis))
    : audioProgress;
  const visibleMiniPlayer = playbackMode === "audio" ? miniPlayerTrack : null;
  const adsAllowed = ADS_ENABLED && playbackMode === "none" && !videoMiniActive && !pipActive;

  const detailsContent = (
    <DetailsScreen
      video={selectedVideo}
      isFavorite={favorites.includes(selectedVideo.id)}
      loading={detailsLoading}
      quotaExceeded={apiQuotaExceeded}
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
      onShare={() => { void shareVideo(selectedVideo); }}
      onActions={() => setShowActions(true)}
      onOpenSuggestion={playVideo}
      playbackMode={playbackMode}
      youtubePlaying={youtubePlaying}
      onYoutubePlayingChange={setYoutubePlaying}
      videoPlayer={inlineVideoPlayer}
      resumePositionMillis={currentPlaybackPositionMillis}
      onPlaybackPositionChange={updateSharedPlaybackPosition}
      hasMiniPlayer={Boolean(visibleMiniPlayer)}
      compactVideo={videoMiniActive}
      onPiPUnavailable={fallBackToVideoMiniPlayer}
      onOpenCompactVideo={openVideoMiniPlayer}
      onCloseCompactVideo={closeVideoMiniPlayer}
      hostVisible={screen === "details" || pipActive || videoMiniActive}
      screenActive={screen === "details"}
      onPiPStart={() => updatePipActive(true)}
      onPiPStop={() => {
        if (!pipActiveRef.current) return;
        updatePipActive(false);
        setVideoMiniActive(false);
        setScreen("details");
      }}
    />
  );

  const content = screen === "search" ? (
    <SearchScreen
      query={query}
      setQuery={setQuery}
      recentTerms={recentTerms}
      results={searchItems.length ? searchItems : fallbackResults}
      loading={searchLoading}
      offline={searchOffline}
      quotaExceeded={apiQuotaExceeded}
      onBack={() => setScreen("tabs")}
      onCommitSearch={commitSearch}
      onPlay={playVideo}
    />
  ) : screen === "details" ? null : screen === "videoPlayer" ? (
    <VideoPlayerScreen
      video={selectedVideo}
      videoPlayer={inlineVideoPlayer}
      youtubePlaying={youtubePlaying}
      resumePositionMillis={currentPlaybackPositionMillis}
      onYoutubePlayingChange={setYoutubePlaying}
      onPlaybackPositionChange={updateSharedPlaybackPosition}
      onBack={leaveDetails}
      onPiPUnavailable={fallBackToVideoMiniPlayer}
      onPiPStart={() => updatePipActive(true)}
      onPiPStop={() => {
        if (!pipActiveRef.current) return;
        updatePipActive(false);
        setVideoMiniActive(false);
        setScreen("details");
      }}
    />
  ) : screen === "audioPlayer" ? (
    <AudioPlayerScreen video={selectedVideo} onBack={() => setScreen("tabs")} onDetails={() => setScreen("details")} />
  ) : (
    <TabsShell
      activeTab={activeTab}
      setActiveTab={setActiveTab}
      showAds={adsAllowed}
    >
      {activeTab === "home" && (
        <HomeScreen
          items={homeItems}
          activeCategory={homeCategory}
          loading={homeLoading}
          offline={homeOffline}
          quotaExceeded={apiQuotaExceeded}
          showAds={adsAllowed}
          onCategoryChange={setHomeCategory}
          onPlay={playVideo}
          onSearch={() => setScreen("search")}
        />
      )}
      {activeTab === "library" && (
        <LibraryScreen favorites={favorites} history={history} onOpen={openDetails} onPlay={playVideo} onActions={() => setShowActions(true)} showAds={adsAllowed} />
      )}
      {activeTab === "settings" && <SettingsScreen showAds={adsAllowed} />}
    </TabsShell>
  );

  return (
    <SafeAreaProvider>
      <View style={styles.app}>
        <StatusBar style="light" />
        <VideoMiniWindow
          visible={videoMiniActive}
          interactive={screen === "details"}
          hiddenStyle={screen === "details" ? styles.detailsHost : pipActive ? styles.pipHost : styles.inactiveDetailsHost}
        >
          <View
            pointerEvents={screen === "details" || videoMiniActive ? "auto" : "none"}
            style={screen === "details" ? styles.detailsHost : videoMiniActive ? styles.miniDetailsContent : pipActive ? styles.pipHost : styles.inactiveDetailsHost}
          >
            {detailsContent}
          </View>
        </VideoMiniWindow>
        {content}
        {visibleMiniPlayer ? (
          <MiniPlayerBar
            title={visibleMiniPlayer.title}
            channel={visibleMiniPlayer.channel}
            thumb={visibleMiniPlayer.thumb}
            progress={miniAudioProgress}
            playing={miniAudioPlaying}
            bottom={screen === "tabs" ? 64 : 12}
            onPress={returnToVideoFromMiniPlayer}
            onPlayPress={toggleMiniAudio}
          />
        ) : null}
        {showActions && (
          <ActionSheet
            video={selectedVideo}
            isFavorite={favorites.includes(selectedVideo.id)}
            onClose={() => setShowActions(false)}
            onShare={() => {
              setShowActions(false);
              void shareVideo(selectedVideo);
            }}
            onCopyLink={() => copyVideoLink(selectedVideo)}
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
      <Text style={styles.splashFooter}>Music · Videos · Library</Text>
    </ImageBackground>
  );
}

function TabsShell({
  activeTab,
  setActiveTab,
  showAds,
  children
}: {
  activeTab: TabKey;
  setActiveTab: (tab: TabKey) => void;
  showAds: boolean;
  children: React.ReactNode;
}) {
  return (
    <SafeAreaView style={styles.safe} edges={["left", "right", "bottom"]}>
      <View style={styles.main}>{children}</View>
      {showAds && activeTab === "library" ? (
        <View pointerEvents="box-none" style={styles.tabAdPlacement}>
          <AdSlot type="banner" />
        </View>
      ) : null}
      {showAds && activeTab === "settings" ? (
        <View pointerEvents="box-none" style={styles.tabAdPlacement}>
          <AdSlot type="banner" />
        </View>
      ) : null}
      <View style={styles.tabBar}>
        <TabButton tab="home" activeTab={activeTab} label="Home" icon="home-outline" activeIcon="home" onPress={setActiveTab} />
        <TabButton tab="library" activeTab={activeTab} label="Library" icon="library-outline" activeIcon="library" onPress={setActiveTab} />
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
    <Pressable
      style={({ pressed }) => [styles.tabButton, pressed && styles.tabButtonPressed]}
      onPress={() => onPress(tab)}
      accessibilityRole="tab"
      accessibilityLabel={label}
      accessibilityState={{ selected: active }}
    >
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
  quotaExceeded,
  showAds,
  onCategoryChange,
  onPlay,
  onSearch
}: {
  items: Video[];
  activeCategory: NovaCategory;
  loading: boolean;
  offline: boolean;
  quotaExceeded: boolean;
  showAds: boolean;
  onCategoryChange: (category: NovaCategory) => void;
  onPlay: (video: Video) => void;
  onSearch: () => void;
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
          onPlay={() => onPlay(featured)}
          onSearch={onSearch}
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
        {(loading || offline || quotaExceeded) && (
          <View style={styles.homeStatus}>
            <Ionicons name={quotaExceeded ? "alert-circle-outline" : offline ? "cloud-offline-outline" : "sync-outline"} size={15} color={theme.primary2} />
            <Text style={styles.homeStatusText}>{quotaExceeded ? "YouTube API quota reached. Showing local fallback content." : loading ? "Loading videos..." : "API unavailable, showing local mock content."}</Text>
          </View>
        )}
        <View style={styles.nightFeed}>
          {feed.length === 0 && !loading && <EmptyState icon="videocam-outline" title="No items found" copy="Try another category or check the API connection." />}
          {(feed.length ? feed : fallbackVideosFor(activeCategory).slice(1)).map((video, index) => (
            <React.Fragment key={`night-${video.id}`}>
              <MediaRow
                item={video}
                badge={video.live ? "Live" : mixed ? categoryLabel[video.category || "trending"] : undefined}
                onPress={() => onPlay(video)}
                onPlay={() => onPlay(video)}
              />
              {showAds && (index + 1) % 4 === 0 ? <AdSlot type="native" /> : null}
            </React.Fragment>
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
  quotaExceeded,
  onBack,
  onCommitSearch,
  onPlay
}: {
  query: string;
  setQuery: (text: string) => void;
  recentTerms: string[];
  results: Video[];
  loading: boolean;
  offline: boolean;
  quotaExceeded: boolean;
  onBack: () => void;
  onCommitSearch: (term?: string) => void;
  onPlay: (video: Video) => void;
}) {
  const insets = useSafeAreaInsets();
  return (
    <View style={styles.bgImage}>
      <ScrollView contentContainerStyle={[styles.scrollContent, { paddingTop: insets.top + 12 }]} showsVerticalScrollIndicator={false}>
        <View style={styles.searchHeader}>
          <IconButton icon="chevron-back" onPress={onBack} accessibilityLabel="Back to home" />
          <View style={[styles.searchPill, styles.searchInputWrap]}>
            <Ionicons name="search" size={16} color={theme.muted} />
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder="Search videos..."
              placeholderTextColor={theme.textMuted}
              accessibilityLabel="Search videos"
              style={styles.searchInput}
              returnKeyType="search"
              onSubmitEditing={() => onCommitSearch()}
            />
            {query.length > 0 && (
              <Pressable
                style={styles.searchClearButton}
                onPress={() => setQuery("")}
                accessibilityRole="button"
                accessibilityLabel="Clear search"
                hitSlop={4}
              >
                <Ionicons name="close" size={16} color={theme.muted} />
              </Pressable>
            )}
          </View>
        </View>
        {query.trim() ? (
          <>
            <Text style={styles.screenTitleSmall}>Search Results</Text>
            {loading && <InlineStatus icon="sync-outline" text="Searching..." />}
            {quotaExceeded ? <InlineStatus icon="alert-circle-outline" text="YouTube API quota reached. Please try again later." /> : null}
            {offline && !quotaExceeded ? <InlineStatus icon="cloud-offline-outline" text="API unavailable, showing local fallback results." /> : null}
            {!loading && results.length === 0 && <EmptyState icon="search-outline" title="No results" copy="Try a different search query." />}
            <View style={styles.searchResults}>
              {results.map((video) => (
                <MediaRow key={video.id} item={video} onPress={() => onPlay(video)} onPlay={() => onPlay(video)} />
              ))}
            </View>
          </>
        ) : (
          <>
            <Text style={styles.screenTitleSmall}>Recent searches</Text>
            {recentTerms.map((term) => (
              <Pressable
                key={term}
                style={({ pressed }) => [styles.searchLine, pressed && styles.searchLinePressed]}
                onPress={() => onCommitSearch(term)}
                accessibilityRole="button"
                accessibilityLabel={`Search for ${term}`}
              >
                <Ionicons name="time-outline" size={18} color={theme.muted} />
                <Text style={styles.searchLineText}>{term}</Text>
              </Pressable>
            ))}
            <Text style={styles.screenTitleSmall}>Suggestions</Text>
            {suggestions.map((term) => (
              <Pressable
                key={term}
                style={({ pressed }) => [styles.searchLine, pressed && styles.searchLinePressed]}
                onPress={() => onCommitSearch(term)}
                accessibilityRole="button"
                accessibilityLabel={`Search for ${term}`}
              >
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
  quotaExceeded,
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
  onShare,
  onActions,
  onOpenSuggestion,
  playbackMode,
  youtubePlaying,
  onYoutubePlayingChange,
  videoPlayer,
  resumePositionMillis,
  onPlaybackPositionChange,
  hasMiniPlayer,
  compactVideo,
  onPiPUnavailable,
  onOpenCompactVideo,
  onCloseCompactVideo,
  hostVisible,
  screenActive,
  onPiPStart,
  onPiPStop
}: {
  video: Video;
  isFavorite: boolean;
  loading: boolean;
  quotaExceeded: boolean;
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
  onShare: () => void;
  onActions: () => void;
  onOpenSuggestion: (video: Video) => void;
  playbackMode: PlaybackMode;
  youtubePlaying: boolean;
  onYoutubePlayingChange: (playing: boolean) => void;
  videoPlayer: VideoPlayer;
  resumePositionMillis: number;
  onPlaybackPositionChange: (positionMillis: number) => void;
  hasMiniPlayer: boolean;
  compactVideo: boolean;
  onPiPUnavailable: () => void;
  onOpenCompactVideo: () => void;
  onCloseCompactVideo: () => void;
  hostVisible: boolean;
  screenActive: boolean;
  onPiPStart: () => void;
  onPiPStop: () => void;
}) {
  const insets = useSafeAreaInsets();
  const { width: windowWidth } = useWindowDimensions();
  const videoViewRef = useRef<VideoView>(null);
  const youtubeRef = useRef<YouTubeEmbedHandle>(null);
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const youtubeBackTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const playingRef = useRef(false);
  const resumeAppliedRef = useRef(false);
  const [youtubeError, setYoutubeError] = useState<string | null>(null);
  const [youtubeBufferingState, setYoutubeBufferingState] = useState(false);
  const [overlayVisible, setOverlayVisible] = useState(true);
  const [youtubeBackVisible, setYoutubeBackVisible] = useState(true);
  const [isPlaying, setIsPlaying] = useState(false);
  const [hasStarted, setHasStarted] = useState(false);
  const [hasEnded, setHasEnded] = useState(false);
  const [positionMillis, setPositionMillis] = useState(0);
  const [durationMillis, setDurationMillis] = useState(0);
  const { streamError, buffering, onStatus } = useInlineStream(video, videoPlayer);
  const videoMode = playbackMode === "video";
  const youtubeId = youtubeIdForVideo(video);
  const isYoutubeVideo = Boolean(youtubeId);
  const hasStream = Boolean(video.streamUrl) && video.playbackKind === "video";
  const playerError = videoMode ? streamError || youtubeError || playbackError : null;
  const inlineVideo = videoMode && (hasStream || isYoutubeVideo) && !playerError;
  const youtubeBuffering = isYoutubeVideo && (youtubeBufferingState || (youtubePlaying && !isPlaying));
  const showLoading = videoMode && (resolving || (inlineVideo && (buffering || youtubeBuffering)));
  const showPlaybackControls = !isYoutubeVideo && !compactVideo && inlineVideo && !showLoading && !playerError && overlayVisible;
  const showProgress = !isYoutubeVideo && !compactVideo && hasStarted && !hasEnded && !showLoading && !playerError && (!isPlaying || overlayVisible);
  const showSeekControls = showPlaybackControls && hasStarted;
  const showPlayerChrome = !isYoutubeVideo && !compactVideo && inlineVideo && hasStarted && !showLoading && !playerError && overlayVisible;
  const showYoutubeBack = isYoutubeVideo && !compactVideo && inlineVideo && !showLoading && !playerError && youtubeBackVisible;

  const scheduleYoutubeBackHide = () => {
    if (youtubeBackTimer.current) clearTimeout(youtubeBackTimer.current);
    youtubeBackTimer.current = setTimeout(() => setYoutubeBackVisible(false), 3000);
  };
  const revealYoutubeBack = () => {
    setYoutubeBackVisible(true);
    scheduleYoutubeBackHide();
  };

  const handleYoutubeStateChange = (state: PLAYER_STATES) => {
    const playing = state === PLAYER_STATES.PLAYING;
    const ended = state === PLAYER_STATES.ENDED;
    const loading = state === PLAYER_STATES.BUFFERING || state === PLAYER_STATES.UNSTARTED;
    setIsPlaying(playing);
    setHasStarted((started) => started || playing || state === PLAYER_STATES.PAUSED || ended);
    setHasEnded(ended);
    if (loading) {
      setYoutubeBufferingState(true);
      playingRef.current = false;
      setOverlayVisible(true);
      clearHideTimer();
    } else if (playing) {
      setYoutubeBufferingState(false);
      onYoutubePlayingChange(true);
      revealYoutubeBack();
      const justStarted = !playingRef.current;
      playingRef.current = true;
      if (justStarted) setOverlayVisible(true);
      scheduleHide();
    } else {
      setYoutubeBufferingState(false);
      if (ended || state === PLAYER_STATES.PAUSED) onYoutubePlayingChange(false);
      playingRef.current = false;
      setOverlayVisible(true);
      clearHideTimer();
    }
  };

  const handleYoutubePosition = (position: number, duration: number) => {
    setPositionMillis(position);
    setDurationMillis(duration);
    onPlaybackPositionChange(position);
  };

  const handleDetailsBack = useCallback(async () => {
    if (!videoMode) {
      onBack();
      return;
    }
    if (isYoutubeVideo || !hasStarted || videoPlayer.status !== "readyToPlay" || !isPictureInPictureSupported()) {
      logPlayer("PiP unavailable; switching to NOVA video mini-player", {
        id: video.id,
        status: videoPlayer.status,
        hasStarted,
        supported: isYoutubeVideo ? false : isPictureInPictureSupported()
      });
      onPiPUnavailable();
      return;
    }
    try {
      const view = videoViewRef.current;
      if (!view) throw new Error("The video surface is not mounted");
      await view.startPictureInPicture();
      onPiPStart();
      onBack();
    } catch (error) {
      logPlayer("PiP unavailable; switching to NOVA video mini-player", { id: video.id, error: String(error) });
      onPiPUnavailable();
    }
  }, [videoMode, onBack, hasStarted, videoPlayer, onPiPStart, onPiPUnavailable, video.id, isYoutubeVideo]);
  const edgeBackHandlers = useEdgeBackPanHandlers(handleDetailsBack);
  const detailsBackHandlerRef = useRef(handleDetailsBack);
  useEffect(() => {
    detailsBackHandlerRef.current = handleDetailsBack;
  }, [handleDetailsBack]);

  useEffect(() => {
    if (!screenActive) return;
    const subscription = BackHandler.addEventListener("hardwareBackPress", () => {
      void detailsBackHandlerRef.current();
      return true;
    });
    return () => subscription.remove();
  }, [screenActive]);

  useEffect(() => {
    if (videoMode) return;
    videoPlayer.pause();
    videoPlayer.replaceAsync(null).catch(() => undefined);
  }, [videoMode, videoPlayer]);

  const clearHideTimer = useCallback(() => {
    if (hideTimer.current) {
      clearTimeout(hideTimer.current);
      hideTimer.current = null;
    }
  }, []);

  useEffect(() => {
    if (youtubeBackTimer.current) clearTimeout(youtubeBackTimer.current);
    setYoutubeBackVisible(true);
    if (!isYoutubeVideo || !inlineVideo || compactVideo || showLoading || playerError) return;
    scheduleYoutubeBackHide();
    return () => {
      if (youtubeBackTimer.current) clearTimeout(youtubeBackTimer.current);
    };
  }, [video.id, isYoutubeVideo, inlineVideo, compactVideo, showLoading, playerError]);

  const scheduleHide = useCallback(() => {
    if (hideTimer.current) clearTimeout(hideTimer.current);
    hideTimer.current = setTimeout(() => setOverlayVisible(false), 2000);
  }, []);

  const revealOverlay = () => {
    setOverlayVisible(true);
    if (playingRef.current) scheduleHide();
  };

  const onVideoStatus = useCallback(() => {
    const next = onStatus();
    setIsPlaying(next.playing);
    setHasEnded(next.ended);
    setPositionMillis(next.positionMillis);
    setDurationMillis(next.durationMillis);
    if (next.playing) setHasStarted(true);
    if (videoPlayer.status === "readyToPlay") {
      const shouldResume = !resumeAppliedRef.current && resumePositionMillis > 0;
      if (shouldResume) {
        resumeAppliedRef.current = true;
        const resumeAt = next.durationMillis
          ? Math.min(resumePositionMillis, next.durationMillis)
          : resumePositionMillis;
        try { videoPlayer.currentTime = resumeAt / 1000; } catch (error) {
          logPlayer("video resume seek failed", { id: video.id, error: String(error) });
        }
      } else {
        onPlaybackPositionChange(next.positionMillis);
      }
    }

    if (next.buffering) {
      playingRef.current = next.playing;
      setOverlayVisible(true);
      clearHideTimer();
      return;
    }
    if (!next.playing) {
      playingRef.current = false;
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
  }, [onStatus, videoPlayer, resumePositionMillis, video.id, onPlaybackPositionChange, clearHideTimer, scheduleHide]);

  useEffect(() => {
    const player = videoPlayer;
    const update = () => onVideoStatus();
    const timeSub = player.addListener("timeUpdate", update);
    const playingSub = player.addListener("playingChange", update);
    const statusSub = player.addListener("statusChange", update);
    const endSub = player.addListener("playToEnd", () => {
      setHasEnded(true);
      setIsPlaying(false);
      setOverlayVisible(true);
    });
    return () => { timeSub.remove(); playingSub.remove(); statusSub.remove(); endSub.remove(); };
  }, [videoPlayer, video.id, onVideoStatus]);

  useEffect(() => {
    setYoutubeError(null);
    setYoutubeBufferingState(false);
    setOverlayVisible(true);
    setIsPlaying(false);
    setHasStarted(false);
    setHasEnded(false);
    setPositionMillis(0);
    setDurationMillis(0);
    resumeAppliedRef.current = false;
    playingRef.current = false;
    clearHideTimer();
    return () => clearHideTimer();
  }, [video.id, video.streamUrl, clearHideTimer]);

  const toggleInlinePlayback = async () => {
    if (showLoading || playerError) return;
    if (hasEnded) {
      videoPlayer.replay();
      setHasEnded(false);
      return;
    }
    if (isPlaying) {
      videoPlayer.pause();
    } else {
      videoPlayer.play();
    }
  };

  const seekInlineVideo = async (offsetMillis: number) => {
    if (showLoading || playerError || !hasStarted) return;
    if (offsetMillis > 0 && durationMillis <= 0) return;
    const targetPosition = offsetMillis < 0
      ? Math.max(0, positionMillis + offsetMillis)
      : Math.min(durationMillis, positionMillis + offsetMillis);
    try {
      if (isYoutubeVideo) {
        youtubeRef.current?.seekTo(targetPosition);
        setPositionMillis(targetPosition);
        onPlaybackPositionChange(targetPosition);
        revealOverlay();
        return;
      }
      videoPlayer.currentTime = targetPosition / 1000;
      setPositionMillis(targetPosition);
      onPlaybackPositionChange(targetPosition);
      revealOverlay();
    } catch (error) {
      logPlayer("inline seek failed", { id: video.id, targetPosition, error: String(error) });
    }
  };

  const progress = durationMillis > 0 ? Math.min(100, Math.max(0, (positionMillis / durationMillis) * 100)) : 0;

  return (
    <SafeAreaView style={[styles.safe, compactVideo ? styles.compactDetailsSafe : null]} edges={compactVideo ? [] : ["left", "right", "bottom"]}>
      <ScrollView
        style={[styles.detailScreen, compactVideo ? styles.compactDetailScreen : null]}
        contentContainerStyle={[styles.detailScrollContent, hasMiniPlayer && !compactVideo ? styles.detailScrollWithMini : null, compactVideo ? styles.compactDetailContent : null]}
        showsVerticalScrollIndicator={false}
        scrollEnabled={!compactVideo}
        scrollEventThrottle={16}
        onScroll={({ nativeEvent }) => {
          const { layoutMeasurement, contentOffset, contentSize } = nativeEvent;
          if (layoutMeasurement.height + contentOffset.y >= contentSize.height - 280) onLoadMore();
        }}
      >
        <View style={[styles.inlinePlayer, compactVideo ? styles.compactInlinePlayer : { paddingTop: insets.top }]}>
          <View style={styles.inlineStage}>
            {inlineVideo && isYoutubeVideo && hostVisible && youtubeId ? (
              <YouTubeEmbed
                ref={youtubeRef}
                videoId={youtubeId}
                playing={youtubePlaying}
                startPositionMillis={resumePositionMillis}
                width={compactVideo ? Math.round(windowWidth * 0.6) : windowWidth}
                height={compactVideo ? Math.round(windowWidth * 0.6 * 9 / 16) : Math.round(windowWidth * 9 / 16)}
                style={StyleSheet.absoluteFill}
                onStateChange={handleYoutubeStateChange}
                onPositionChange={handleYoutubePosition}
                onInteraction={revealYoutubeBack}
                onError={(message) => {
                  onYoutubePlayingChange(false);
                  setIsPlaying(false);
                  setYoutubeError(message);
                }}
              />
            ) : inlineVideo && !isYoutubeVideo && hostVisible ? (
              <VideoView
                ref={videoViewRef}
                player={videoPlayer}
                style={StyleSheet.absoluteFill}
                contentFit="contain"
                nativeControls={false}
                allowsPictureInPicture
                startsPictureInPictureAutomatically
                onPictureInPictureStart={onPiPStart}
                onPictureInPictureStop={onPiPStop}
              />
            ) : !inlineVideo || !hostVisible ? (
              <ImageBackground source={{ uri: video.thumb || video.hero }} style={StyleSheet.absoluteFill} imageStyle={styles.inlinePoster}>
                <View style={styles.inlineScrim} />
                {playerError ? (
                  <View style={styles.inlinePlayHit}>
                    <Text style={styles.inlinePlayerStatus}>{playerError}</Text>
                    <Pressable style={styles.inlineRetryButton} onPress={() => { setYoutubeError(null); onPlay(); }}>
                      <Text style={styles.inlineRetryText}>Retry</Text>
                    </Pressable>
                  </View>
                ) : videoMode && resolving ? null : (
                  <View style={styles.inlinePlayHit}>
                    <PlayerGlassButton
                      icon="play"
                      size={60}
                      iconSize={28}
                      accessibilityLabel="Play video"
                      onPress={onPlay}
                    />
                  </View>
                )}
                {!(videoMode && resolving) && !playerError ? <DurationBadge duration={video.duration} /> : null}
              </ImageBackground>
              ) : null}
            {compactVideo ? (
              <Pressable
                style={styles.compactVideoReturn}
                onPress={onOpenCompactVideo}
                accessibilityRole="button"
                accessibilityLabel={`Return to ${video.title} video`}
                accessibilityHint="Opens the video player"
              >
                <Pressable
                  style={styles.compactVideoClose}
                  onPress={(event) => {
                    event.stopPropagation();
                    onCloseCompactVideo();
                  }}
                  accessibilityRole="button"
                  accessibilityLabel="Stop and close mini video"
                >
                  <Ionicons name="close" size={17} color="#fff" />
                </Pressable>
              </Pressable>
            ) : null}
            {showLoading ? (
              <View style={[styles.inlinePlayHit, styles.inlineLoadingOverlay]} pointerEvents="none">
                <ActivityIndicator size="large" color={theme.primary2} />
                <Text style={styles.inlinePlayerStatus}>Loading video...</Text>
              </View>
            ) : null}
            {inlineVideo && !isYoutubeVideo && !showLoading && !overlayVisible ? (
              <Pressable style={styles.inlineTapCatch} onPress={revealOverlay} />
            ) : null}
            {showPlaybackControls ? (
              <Pressable style={styles.inlineControlLayer} onPress={toggleInlinePlayback}>
                <View style={styles.inlinePlaybackCluster}>
                  {showSeekControls ? (
                    <PlayerGlassButton
                      icon="play-back"
                      badge="30"
                      size={48}
                      iconSize={20}
                      accessibilityLabel="Back 30 seconds"
                      onPress={(event) => {
                        event.stopPropagation();
                        seekInlineVideo(-30000);
                      }}
                    />
                  ) : null}
                  <PlayerGlassButton
                    icon={isPlaying ? "pause" : "play"}
                    size={60}
                    iconSize={28}
                    accessibilityLabel={isPlaying ? "Pause" : "Play"}
                    onPress={(event) => {
                      event.stopPropagation();
                      toggleInlinePlayback();
                    }}
                  />
                  {showSeekControls ? (
                    <PlayerGlassButton
                      icon="play-forward"
                      badge="30"
                      size={48}
                      iconSize={20}
                      accessibilityLabel="Forward 30 seconds"
                      disabled={durationMillis <= 0}
                      onPress={(event) => {
                        event.stopPropagation();
                        seekInlineVideo(30000);
                      }}
                    />
                  ) : null}
                </View>
              </Pressable>
            ) : null}
            {showProgress ? (
              <View style={styles.inlineProgressWrap} pointerEvents="none">
                <ProgressBar value={progress} />
              </View>
            ) : null}
            {showPlayerChrome ? (
              <View style={styles.inlineChrome} pointerEvents="box-none">
                <PlayerGlassButton icon="chevron-back" size={42} iconSize={19} accessibilityLabel="Back" onPress={handleDetailsBack} />
                <PlayerGlassButton icon="scan-outline" size={42} iconSize={19} accessibilityLabel="Fullscreen" onPress={onFullscreen} />
              </View>
            ) : null}
            {showYoutubeBack ? (
              <View style={[styles.inlineChrome, styles.youtubeBackChrome]} pointerEvents="box-none">
                <PlayerGlassButton icon="chevron-back" size={38} iconSize={18} accessibilityLabel="Back" onPress={handleDetailsBack} />
              </View>
            ) : null}
            {playbackMode === "audio" ? (
              <View style={styles.inlineChrome} pointerEvents="box-none">
                <PlayerGlassButton icon="chevron-back" size={42} iconSize={19} accessibilityLabel="Back" onPress={handleDetailsBack} />
              </View>
            ) : null}
            {playerError && !showLoading ? (
              <View style={styles.inlineChrome} pointerEvents="box-none">
                <PlayerGlassButton icon="chevron-back" size={42} iconSize={19} accessibilityLabel="Back" onPress={handleDetailsBack} />
              </View>
            ) : null}
          </View>
        </View>
        {!compactVideo ? <View style={styles.detailBody}>
          {loading && <InlineStatus icon="sync-outline" text="Loading video details..." />}
          {audioError ? <InlineStatus icon="alert-circle-outline" text={audioError} /> : null}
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
            <RoundAction icon="share-social-outline" label="Share" onPress={onShare} />
            {(video.sourceType === "rss-podcast" && video.audioUrl || video.localFileType === "audio" && video.localFileUri) ? (
              <RoundAction icon="musical-notes-outline" label="Audio" onPress={onAudio} />
            ) : null}
            <RoundAction
              icon="download-outline"
              label="Télécharger"
              disabled={!DOWNLOADS_ENABLED}
              onPress={() => {
                if (!DOWNLOADS_ENABLED) {
                  Alert.alert("Bientôt disponible");
                  return;
                }
                if (video.sourceType !== "rss-podcast" || !video.audioUrl) {
                  Alert.alert("Téléchargement indisponible", "Seuls les épisodes de podcast RSS confirmés sont admissibles.");
                  return;
                }
                Alert.alert("Bientôt disponible");
              }}
            />
            <RoundAction icon="ellipsis-horizontal" label="More" onPress={onActions} />
          </View>
          <Text style={styles.screenTitleSmall}>Up next</Text>
          {quotaExceeded ? <InlineStatus icon="alert-circle-outline" text="YouTube API quota reached. Please try again later." /> : null}
          {upNextLoading ? <InlineStatus icon="sync-outline" text="Loading suggestions..." /> : null}
          <View style={styles.upNextList}>
            {(upNext.length ? upNext : fallbackVideosFor(video.category || "trending").filter((item) => item.id !== video.id)).map((item) => (
              <MediaRow key={`upnext-${item.id}`} item={item} onPress={() => onOpenSuggestion(item)} onPlay={() => onOpenSuggestion(item)} />
            ))}
          </View>
          {upNextLoadingMore ? <InlineStatus icon="sync-outline" text="Loading more..." /> : null}
          {!upNextLoading && !upNextLoadingMore && !upNextHasMore && upNext.length > 0 ? (
            <Text style={styles.upNextEnd}>No more suggestions</Text>
          ) : null}
        </View> : null}
      </ScrollView>
      <View {...edgeBackHandlers} style={styles.edgeBackGesture} />
    </SafeAreaView>
  );
}

function VideoPlayerScreen({
  video,
  videoPlayer,
  youtubePlaying,
  resumePositionMillis,
  onYoutubePlayingChange,
  onPlaybackPositionChange,
  onBack,
  onPiPUnavailable,
  onPiPStart,
  onPiPStop
}: {
  video: Video;
  videoPlayer: VideoPlayer;
  youtubePlaying: boolean;
  resumePositionMillis: number;
  onYoutubePlayingChange: (playing: boolean) => void;
  onPlaybackPositionChange: (positionMillis: number) => void;
  onBack: () => void;
  onPiPUnavailable: () => void;
  onPiPStart: () => void;
  onPiPStop: () => void;
}) {
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const videoViewRef = useRef<VideoView>(null);
  const backHideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [backVisible, setBackVisible] = useState(true);
  const youtubeId = youtubeIdForVideo(video);
  const isYoutubeVideo = Boolean(youtubeId);
  const hasStream = Boolean(video.streamUrl) && video.playbackKind === "video";
  const { streamError, buffering } = useInlineStream(video, videoPlayer);

  const revealBack = () => {
    setBackVisible(true);
    if (backHideTimer.current) clearTimeout(backHideTimer.current);
    backHideTimer.current = setTimeout(() => setBackVisible(false), 3000);
  };

  useEffect(() => {
    setBackVisible(true);
    if (backHideTimer.current) clearTimeout(backHideTimer.current);
    backHideTimer.current = setTimeout(() => setBackVisible(false), 3000);
    return () => {
      if (backHideTimer.current) clearTimeout(backHideTimer.current);
    };
  }, [video.id]);

  const requestBack = useCallback(async () => {
    if (isYoutubeVideo || !hasStream || videoPlayer.status !== "readyToPlay" || !isPictureInPictureSupported()) {
      logPlayer("fullscreen PiP unavailable; switching to NOVA video mini-player", {
        id: video.id,
        status: videoPlayer.status,
        supported: isYoutubeVideo ? false : isPictureInPictureSupported()
      });
      onPiPUnavailable();
      return;
    }
    try {
      const view = videoViewRef.current;
      if (!view) throw new Error("The fullscreen video surface is not mounted");
      await view.startPictureInPicture();
      onPiPStart();
      onBack();
    } catch (error) {
      logPlayer("fullscreen PiP unavailable; keeping playback", { id: video.id, error: String(error) });
      onPiPUnavailable();
    }
  }, [hasStream, isYoutubeVideo, videoPlayer, onPiPStart, onBack, onPiPUnavailable, video.id]);
  const fullscreenBackHandlerRef = useRef(requestBack);
  useEffect(() => {
    fullscreenBackHandlerRef.current = requestBack;
  }, [requestBack]);

  useEffect(() => {
    const subscription = BackHandler.addEventListener("hardwareBackPress", () => {
      void fullscreenBackHandlerRef.current();
      return true;
    });
    return () => subscription.remove();
  }, []);
  const edgeBackHandlers = useEdgeBackPanHandlers(requestBack);

  return (
    <SafeAreaView style={styles.playerSafe} edges={["left", "right", "bottom"]}>
      <View style={styles.fullPlayer}>
        {isYoutubeVideo && youtubeId ? (
          <YouTubeEmbed
            videoId={youtubeId}
            playing={youtubePlaying}
            startPositionMillis={resumePositionMillis}
            width={windowWidth}
            height={Math.min(windowHeight, Math.round(windowWidth * 9 / 16))}
            style={styles.fullYoutubeFrame}
            onStateChange={(state) => {
              if (state === PLAYER_STATES.PLAYING) {
                onYoutubePlayingChange(true);
                revealBack();
              }
              else if (state === PLAYER_STATES.PAUSED || state === PLAYER_STATES.ENDED) onYoutubePlayingChange(false);
            }}
            onPositionChange={(position) => onPlaybackPositionChange(position)}
            onInteraction={revealBack}
            onError={() => onYoutubePlayingChange(false)}
          />
        ) : hasStream && !streamError ? (
          <VideoView
            ref={videoViewRef}
            player={videoPlayer}
            style={StyleSheet.absoluteFill}
            contentFit="contain"
            nativeControls
            allowsPictureInPicture
            startsPictureInPictureAutomatically
            onTouchStart={revealBack}
            onPictureInPictureStart={onPiPStart}
            onPictureInPictureStop={onPiPStop}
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
        ) : null}
        {(!isYoutubeVideo || backVisible) ? (
          <View style={styles.floatingTop} pointerEvents="box-none">
            <Pressable
              onPress={requestBack}
              style={styles.playerBackButton}
              accessibilityRole="button"
              accessibilityLabel="Back"
              hitSlop={10}
            >
              <Ionicons name="chevron-back" size={22} color="rgba(255,255,255,0.88)" />
            </Pressable>
          </View>
        ) : null}
        <View style={styles.playerBottom}>
          <Text style={styles.playerTitle}>{video.title}</Text>
          <Text style={styles.videoMeta}>{video.channel}</Text>
        </View>
      </View>
      <View {...edgeBackHandlers} style={styles.edgeBackGesture} />
    </SafeAreaView>
  );
}

function AudioPlayerScreen({ video, onBack, onDetails }: { video: Video; onBack: () => void; onDetails: () => void }) {
  const [streamError, setStreamError] = useState<string | null>(null);

  useEffect(() => {
    if (!video.streamUrl) return;
    let sound: AudioPlayer | undefined;
    setStreamError(null);

    sound = createAudioPlayer({ uri: video.streamUrl, headers: video.streamHeaders });
    const statusSub = sound.addListener("playbackStatusUpdate", (status) => {
      if (status.error) setStreamError(PLAYBACK_FAIL_TEXT);
    });
    sound.play();

    return () => {
      statusSub.remove();
      sound?.remove();
    };
  }, [video.id, video.streamUrl, video.streamHeaders]);

  return (
    <SafeAreaView style={styles.safe} edges={["left", "right", "bottom"]}>
      <ImageBackground source={{ uri: video.hero }} blurRadius={30} style={styles.audioScreen}>
        <LinearGradient colors={["rgba(7,8,12,0.58)", theme.bg]} style={StyleSheet.absoluteFill} />
        <View style={styles.floatingTop} pointerEvents="box-none">
          <IconCircle icon="chevron-back" onPress={onBack} />
          <IconCircle icon="ellipsis-vertical" onPress={onDetails} />
        </View>
        <Image source={{ uri: video.thumb }} style={styles.albumArt} />
        <Text style={styles.audioTitle}>{video.title}</Text>
        <Text style={styles.audioArtist}>{video.channel}</Text>
        {streamError ? <Text style={styles.playerErrorText}>{streamError}</Text> : null}
        <View style={styles.upNext}>
          <Text style={styles.upNextLabel}>Up Next</Text>
          <ResultMini video={videos[4]} />
        </View>
      </ImageBackground>
    </SafeAreaView>
  );
}

function LibraryScreen({
  favorites,
  history,
  onOpen,
  onPlay,
  onActions,
  showAds
}: {
  favorites: string[];
  history: string[];
  onOpen: (video: Video) => void;
  onPlay: (video: Video) => void;
  onActions: () => void;
  showAds: boolean;
}) {
  const favoriteVideos = videos.filter((video) => favorites.includes(video.id));
  const historyVideos = history.map((id) => videos.find((video) => video.id === id)).filter(Boolean) as Video[];
  const savedVideos = [...favoriteVideos, ...historyVideos.filter((video) => !favorites.includes(video.id))];
  const libraryItemCounter = { current: 0 };
  return (
    <View style={styles.plainScreen}>
      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        <View style={styles.headerRow}>
          <Text style={styles.screenTitle}>Library</Text>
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
        </View>
        <Text style={styles.screenTitleSmall}>Favorites</Text>
        {favoriteVideos.length === 0 && <EmptyState icon="heart-outline" title="No favorites yet" copy="Save videos from details or the action sheet." />}
        {renderLibraryRows(favoriteVideos, "favorite", showAds, libraryItemCounter, onOpen, onPlay, onActions)}
        <Text style={styles.screenTitleSmall}>Recently watched</Text>
        {renderLibraryRows(historyVideos, "history", showAds, libraryItemCounter, onOpen, onPlay, onActions)}
        <Text style={styles.screenTitleSmall}>Your saved content</Text>
        {renderLibraryRows(savedVideos, "saved", showAds, libraryItemCounter, onOpen, onPlay, onActions)}
      </ScrollView>
    </View>
  );
}

function renderLibraryRows(
  items: Video[],
  keyPrefix: string,
  showAds: boolean,
  itemCounter: { current: number },
  onOpen: (video: Video) => void,
  onPlay: (video: Video) => void,
  onActions: () => void
) {
  const rows: React.ReactNode[] = [];
  items.forEach((video) => {
    rows.push(<LibraryRow key={`${keyPrefix}-${video.id}`} video={video} onOpen={onOpen} onPlay={onPlay} onActions={onActions} />);
    itemCounter.current += 1;
    if (showAds && itemCounter.current % 4 === 0) {
      rows.push(<AdSlot key={`${keyPrefix}-ad-${itemCounter.current}`} type="native" />);
    }
  });
  return rows;
}

function SettingsScreen({ showAds }: { showAds: boolean }) {
  const openLegalLink = (url: string) => {
    Linking.openURL(url).catch(() => {
      Alert.alert("Lien indisponible", "Impossible d’ouvrir cette page pour le moment.");
    });
  };

  return (
    <View style={styles.plainScreen}>
      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        <View style={styles.headerRow}>
          <Text style={styles.screenTitle}>Settings</Text>
        </View>
        <View style={styles.profileCard}>
          <AppLogo />
          <View>
            <Text style={styles.channelName}>NOVA</Text>
            <Text style={styles.videoMeta}>YouTube Media Hub · Local only</Text>
          </View>
        </View>
        <Text style={styles.settingsUnavailable}>No additional settings are available yet.</Text>
        <Text style={styles.screenTitleSmall}>Légal</Text>
        <Text style={styles.legalNotice}>Ce service utilise les services API YouTube.</Text>
        <Pressable
          onPress={() => openLegalLink("https://www.youtube.com/t/terms")}
          accessibilityRole="link"
          accessibilityLabel="Conditions d’utilisation YouTube"
          style={({ pressed }) => [styles.legalLink, pressed && styles.legalLinkPressed]}
        >
          <Text style={styles.legalLinkText}>Conditions d’utilisation YouTube</Text>
          <Ionicons name="open-outline" size={16} color={theme.textMuted} />
        </Pressable>
        <Pressable
          onPress={() => openLegalLink("https://policies.google.com/privacy")}
          accessibilityRole="link"
          accessibilityLabel="Politique de confidentialité Google"
          style={({ pressed }) => [styles.legalLink, pressed && styles.legalLinkPressed]}
        >
          <Text style={styles.legalLinkText}>Confidentialité Google</Text>
          <Ionicons name="open-outline" size={16} color={theme.textMuted} />
        </Pressable>
        <Pressable
          onPress={() => openLegalLink(NOVA_PRIVACY_POLICY_URL)}
          accessibilityRole="link"
          accessibilityLabel="Politique de confidentialité NOVA"
          style={({ pressed }) => [styles.legalLink, pressed && styles.legalLinkPressed]}
        >
          <Text style={styles.legalLinkText}>Confidentialité NOVA</Text>
          <Ionicons name="open-outline" size={16} color={theme.textMuted} />
        </Pressable>
        {showAds ? (
          <AdSlot
            type="rewarded"
            onPress={() => Alert.alert("Bientôt disponible", "Les publicités avec récompense ne sont pas encore activées.")}
          />
        ) : null}
      </ScrollView>
    </View>
  );
}

function ActionSheet({
  video,
  isFavorite,
  onClose,
  onShare,
  onCopyLink,
  onFavorite
}: {
  video: Video;
  isFavorite: boolean;
  onClose: () => void;
  onShare: () => void;
  onCopyLink: () => void;
  onFavorite: () => void;
}) {
  const dismissPanHandlers = useMemo(() => PanResponder.create({
    onMoveShouldSetPanResponder: (_event, gesture) => gesture.dy > 8 && Math.abs(gesture.dy) > Math.abs(gesture.dx) * 1.15,
    onPanResponderRelease: (_event, gesture) => {
      if (gesture.dy > 90) onClose();
    }
  }).panHandlers, [onClose]);

  return (
    <View style={styles.sheetBackdrop}>
      <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
      <BlurView {...dismissPanHandlers} intensity={34} tint="dark" style={styles.actionSheet}>
        <View style={styles.sheetTopRow}>
          <View style={styles.sheetHandle} />
          <Pressable
            style={({ pressed }) => [styles.sheetCloseButton, pressed && styles.sheetActionPressed]}
            onPress={onClose}
            accessibilityRole="button"
            accessibilityLabel="Close"
            hitSlop={8}
          >
            <Ionicons name="close" size={20} color={theme.text} />
          </Pressable>
        </View>
        <ResultMini video={video} meta={publicMeta(video.duration, video.views)} />
        <SheetAction icon={isFavorite ? "heart" : "heart-outline"} label={isFavorite ? "Remove from Favorites" : "Add to Favorites"} onPress={onFavorite} />
        <SheetAction icon="share-social-outline" label="Share" onPress={onShare} />
        <SheetAction icon="link-outline" label="Copy Link" onPress={onCopyLink} />
        <Pressable
          style={({ pressed }) => [styles.cancelButton, pressed && styles.sheetActionPressed]}
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="Close menu"
        >
          <Text style={styles.cancelText}>Cancel</Text>
        </Pressable>
      </BlurView>
    </View>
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
    <View style={styles.libraryRow}>
      <Pressable
        style={({ pressed }) => [styles.libraryOpenArea, pressed && styles.libraryOpenPressed]}
        onPress={() => onOpen(video)}
        accessibilityRole="button"
        accessibilityLabel={`Open ${video.title}, ${video.channel}`}
        accessibilityHint="Opens video details"
      >
        <Image source={{ uri: video.thumb }} style={styles.libraryThumb} />
        <View style={styles.libraryInfo}>
          <Text numberOfLines={2} style={styles.resultTitle}>{video.title}</Text>
          <Text numberOfLines={1} style={styles.videoMeta}>{video.channel}</Text>
        </View>
      </Pressable>
      <View style={styles.rowActions}>
        <Pressable
          onPress={() => onPlay(video)}
          style={({ pressed }) => [styles.rowActionButton, pressed && styles.rowActionPressed]}
          accessibilityRole="button"
          accessibilityLabel={`Play ${video.title}`}
        >
          <Ionicons name="play" size={14} color="#fff" />
          <Text style={styles.rowActionText}>Play</Text>
        </Pressable>
        <Pressable
          onPress={onActions}
          style={({ pressed }) => [styles.rowActionButton, styles.rowActionIconButton, pressed && styles.rowActionPressed]}
          accessibilityRole="button"
          accessibilityLabel={`More actions for ${video.title}`}
        >
          <Ionicons name="ellipsis-horizontal" size={16} color="#fff" />
        </Pressable>
      </View>
    </View>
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

function RoundAction({
  icon,
  label,
  active,
  disabled = false,
  onPress
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  active?: boolean;
  disabled?: boolean;
  onPress?: () => void;
}) {
  return (
    <Pressable
      style={({ pressed }) => [styles.roundAction, disabled && styles.roundActionDisabled, pressed && !disabled && styles.roundActionPressed]}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: Boolean(active) }}
    >
      <View style={[styles.roundActionIcon, active && styles.roundActionActive]}>
        <Ionicons name={icon} size={20} color={disabled ? "rgba(255,255,255,0.45)" : "#FFFFFF"} />
      </View>
      <Text style={[styles.roundActionLabel, disabled && styles.roundActionLabelDisabled]}>{label}</Text>
    </Pressable>
  );
}

function IconCircle({ icon, onPress }: { icon: keyof typeof Ionicons.glyphMap; onPress?: () => void }) {
  return <GlassIconButton icon={icon} onPress={onPress} accessibilityLabel={icon} />;
}

function SheetAction({
  icon,
  label,
  onPress,
  disabled = false
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  onPress?: () => void;
  disabled?: boolean;
}) {
  return (
    <Pressable
      disabled={disabled}
      style={({ pressed }) => [styles.sheetAction, disabled && styles.sheetActionDisabled, pressed && styles.sheetActionPressed]}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
    >
      <Ionicons name={icon} size={20} color="#fff" />
      <Text style={styles.sheetActionText}>{label}</Text>
      {!disabled ? <Ionicons name="chevron-forward" size={16} color="rgba(255,255,255,0.35)" /> : null}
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
  detailsHost: {
    flex: 1
  },
  videoMiniWindow: {
    position: "absolute",
    left: 0,
    top: 0,
    zIndex: 30,
    elevation: 30,
    borderRadius: 16,
    overflow: "hidden",
    backgroundColor: "#000",
    shadowColor: "#000",
    shadowOpacity: 0.4,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 }
  },
  miniDetailsContent: {
    flex: 1,
    width: "100%",
    height: "100%",
    backgroundColor: "#000"
  },
  pipHost: {
    ...StyleSheet.absoluteFill,
    opacity: 0,
    zIndex: -1
  },
  inactiveDetailsHost: {
    ...StyleSheet.absoluteFill,
    opacity: 0,
    zIndex: -2
  },
  safe: {
    flex: 1,
    backgroundColor: theme.bg
  },
  compactDetailsSafe: {
    backgroundColor: "transparent"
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
  searchClearButton: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center"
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
    ...StyleSheet.absoluteFill,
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
  searchLine: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    minHeight: 44,
    paddingVertical: 8
  },
  searchLinePressed: {
    opacity: 0.72
  },
  searchLineText: {
    color: theme.text,
    fontSize: 15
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
  detailScreen: {
    flex: 1,
    backgroundColor: theme.bg
  },
  compactDetailScreen: {
    backgroundColor: "transparent"
  },
  detailScrollContent: {
    paddingBottom: 28
  },
  compactDetailContent: {
    paddingBottom: 0
  },
  detailScrollWithMini: {
    paddingBottom: 108
  },
  inlinePlayer: {
    backgroundColor: "#000"
  },
  compactInlinePlayer: {
    width: "100%",
    paddingTop: 0,
    backgroundColor: "transparent"
  },
  inlineStage: {
    width: "100%",
    aspectRatio: 16 / 9,
    backgroundColor: "#000",
    overflow: "hidden",
    justifyContent: "center"
  },
  compactVideoReturn: {
    ...StyleSheet.absoluteFill,
    zIndex: 5
  },
  compactVideoClose: {
    position: "absolute",
    top: 8,
    right: 8,
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(8,8,10,0.72)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.28)"
  },
  inlinePoster: {
    resizeMode: "cover"
  },
  inlineScrim: {
    ...StyleSheet.absoluteFill,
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
  inlineLoadingOverlay: {
    backgroundColor: "rgba(0,0,0,0.62)"
  },
  inlineRetryButton: {
    minWidth: 96,
    height: 40,
    borderRadius: 20,
    paddingHorizontal: 20,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: theme.primary
  },
  inlineRetryText: {
    color: "#171209",
    fontSize: 14,
    fontWeight: "800"
  },
  inlineControlLayer: {
    ...StyleSheet.absoluteFill,
    zIndex: 2,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(0,0,0,0.2)"
  },
  inlinePlaybackCluster: {
    minWidth: 58,
    height: 62,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 28
  },
  inlineProgressWrap: {
    position: "absolute",
    left: 12,
    right: 12,
    bottom: 6,
    zIndex: 3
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
  youtubeBackChrome: {
    top: 8,
    left: 8,
    right: undefined
  },
  edgeBackGesture: {
    position: "absolute",
    top: 0,
    bottom: 0,
    left: 0,
    width: 28,
    zIndex: 20
  },
  inlineTapCatch: {
    ...StyleSheet.absoluteFill,
    zIndex: 3
  },
  upNextList: {
    gap: 10,
    marginTop: 8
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
  playerBackButton: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(8,8,10,0.38)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.16)"
  },
  heroPlay: {
    alignSelf: "center"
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
  secondaryActions: {
    flexDirection: "row",
    justifyContent: "space-around",
    marginVertical: 18
  },
  roundAction: {
    alignItems: "center",
    gap: 7
  },
  roundActionPressed: {
    opacity: 0.72
  },
  roundActionDisabled: {
    opacity: 0.55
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
  roundActionLabelDisabled: {
    color: "rgba(255,255,255,0.5)"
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
  fullYoutubeFrame: {
    alignSelf: "center"
  },
  playerError: {
    ...StyleSheet.absoluteFill,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 28
  },
  playerErrorText: {
    color: "#fff",
    fontSize: 15,
    textAlign: "center"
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
  settingsUnavailable: {
    color: theme.muted,
    fontSize: 14,
    lineHeight: 20,
    marginTop: 20
  },
  legalNotice: {
    color: theme.muted,
    fontSize: 13,
    lineHeight: 19,
    marginBottom: 6
  },
  legalLink: {
    minHeight: 44,
    paddingVertical: 9,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderBottomWidth: 1,
    borderBottomColor: "rgba(255,255,255,0.06)"
  },
  legalLinkPressed: {
    opacity: 0.72
  },
  legalLinkText: {
    color: theme.text,
    fontSize: 14,
    fontWeight: "600"
  },
  libraryRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: "rgba(255,255,255,0.06)"
  },
  libraryOpenArea: {
    flex: 1,
    minWidth: 0,
    flexDirection: "row",
    alignItems: "center",
    gap: 12
  },
  libraryOpenPressed: {
    opacity: 0.72
  },
  libraryThumb: {
    width: 92,
    height: 62,
    borderRadius: 10
  },
  libraryInfo: {
    flex: 1,
    minWidth: 0
  },
  rowActions: {
    flexDirection: "row",
    gap: 10,
    marginTop: 8
  },
  rowActionButton: {
    minHeight: 44,
    paddingHorizontal: 10,
    borderRadius: 15,
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: "rgba(255,255,255,0.08)"
  },
  rowActionIconButton: {
    minWidth: 44,
    paddingHorizontal: 0,
    alignItems: "center",
    justifyContent: "center"
  },
  rowActionPressed: {
    opacity: 0.72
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
  tabAdPlacement: {
    position: "absolute",
    left: 14,
    right: 14,
    bottom: 62,
    zIndex: 2
  },
  tabButton: {
    flex: 1,
    minHeight: 44,
    alignItems: "center",
    gap: 3
  },
  tabButtonPressed: {
    opacity: 0.72
  },
  tabLabel: {
    color: theme.textMuted,
    fontSize: 9,
    fontWeight: "600"
  },
  tabLabelActive: {
    color: theme.primary2
  },
  sheetBackdrop: {
    ...StyleSheet.absoluteFill,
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
  sheetTopRow: {
    minHeight: 28,
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 8
  },
  sheetCloseButton: {
    position: "absolute",
    right: 0,
    top: -3,
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255,255,255,0.1)"
  },
  sheetAction: {
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    borderTopWidth: 1,
    borderTopColor: "rgba(255,255,255,0.08)"
  },
  sheetActionDisabled: {
    opacity: 0.48
  },
  sheetActionPressed: {
    opacity: 0.72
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
