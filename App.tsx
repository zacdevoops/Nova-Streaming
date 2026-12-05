import { StatusBar } from "expo-status-bar";
import { BlurView } from "expo-blur";
import { LinearGradient } from "expo-linear-gradient";
import { Ionicons } from "@expo/vector-icons";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  BackHandler,
  Image,
  ImageBackground,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions
} from "react-native";
import { SafeAreaProvider, SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { CategoryPill } from "./src/components/CategoryPill";
import { HeroMediaCard } from "./src/components/HeroMediaCard";
import { GlassIconButton } from "./src/components/GlassIconButton";
import { IconButton } from "./src/components/IconButton";
import { MediaRow } from "./src/components/MediaRow";
import { MiniPlayerBar } from "./src/components/MiniPlayerBar";
import { PlayerGlassButton } from "./src/components/PlayerGlassButton";
import { YouTubeEmbed, YouTubeEmbedHandle } from "./src/components/YouTubeEmbed";
import { AudioPlayer, AudioStatus, createAudioPlayer, setAudioModeAsync } from "expo-audio";
import { File, Paths } from "expo-file-system";
import { completeHandler, createDownloadTask, directories, getExistingDownloadTasks, setConfig, type DownloadTask as BackgroundDownloadTask } from "@kesha-antonov/react-native-background-downloader";
import { createVideoPlayer, isPictureInPictureSupported, VideoPlayer, VideoView } from "expo-video";
import { PLAYER_STATES } from "react-native-youtube-iframe";
import { fetchSuggestions, fetchTrending, fetchVideoDetails, NovaApiItem, NovaCategory, NovaDownloadFormat, searchVideos } from "./src/services/novaApi";
import { readDownloadManifest, writeDownloadManifest } from "./src/services/downloadStore";
import { clearAudioSession, readAudioSession, writeAudioSession } from "./src/services/playbackStore";
import { theme } from "./src/theme";

type TabKey = "home" | "library" | "downloads" | "settings";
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
  source?: "mock" | "yt-dlp";
  sourceType?: "youtube" | "rss-podcast" | "open-media" | "local" | "unknown";
  url?: string;
  audioUrl?: string;
  downloadAuthorization?: {
    source: "rss-podcast" | "open-media";
    license: string;
    verified: true;
  };
  formats?: NovaDownloadFormat[];
  streamUrl?: string;
  playbackKind?: "video" | "audio";
  streamHeaders?: Record<string, string>;
  localFileUri?: string;
  localFileType?: "video" | "audio";
};

type Download = {
  id: string;
  video: Video;
  format: NovaDownloadFormat;
  fileUri: string;
  bytesWritten: number;
  totalBytes: number;
  progress: number;
  error?: string;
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

  const onStatus = () => ({
    playing: Boolean(player.playing),
    buffering: player.status === "loading" || buffering,
    ended: false,
    positionMillis: Math.round((player.currentTime || 0) * 1000),
    durationMillis: Math.round((player.duration || 0) * 1000)
  });

  return { streamError, buffering, onStatus };
}

const DOWNLOAD_QUALITY_ORDER: Array<NovaDownloadFormat["quality"]> = ["4K", "1440p", "1080p", "720p", "480p", "360p", "M4A", "MP3"];

function downloadFormatsFor(video: Video) {
  const source = hasVerifiedDownload(video)
    ? (video.formats || []).filter((format) => format.downloadUrl && !format.requiresMerge && ["mp4", "m4a", "mp3"].includes(format.ext))
    : [];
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

function formatBytes(bytes: number) {
  if (!bytes || bytes <= 0) return "0 B";
  const units = ["B", "KB", "MB", "GB", "TB"];
  const tier = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  return `${(bytes / 1024 ** tier).toFixed(tier > 1 ? 1 : 0)} ${units[tier]}`;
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
    sourceType: item.provider,
    url: item.url,
    formats: item.formats,
    downloadAuthorization: item.downloadAuthorization
  };
}

function youtubeIdForVideo(video: Video) {
  if (video.sourceType === "youtube" || video.source === "yt-dlp") {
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

function hasVerifiedDownload(video: Video) {
  if (youtubeIdForVideo(video)) return false;
  const authorization = video.downloadAuthorization;
  if (!authorization?.verified || !authorization.license.trim()) return false;
  if (authorization.source !== "rss-podcast" && authorization.source !== "open-media") return false;
  if (video.sourceType !== authorization.source) return false;
  return (video.formats || []).some((format) => {
    if (!format.downloadUrl || format.requiresMerge) return false;
    try {
      return new URL(format.downloadUrl).protocol === "https:";
    } catch {
      return false;
    }
  });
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
  const [downloads, setDownloads] = useState<Download[]>([]);
  const [downloadsLoaded, setDownloadsLoaded] = useState(false);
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
  const soundRef = useRef<AudioPlayer | null>(null);
  const downloadTasksRef = useRef(new Map<string, BackgroundDownloadTask>());
  const lastAudioPersistedAtRef = useRef(0);
  const [inlineVideoPlayer] = useState(() => {
    const player = createVideoPlayer(null);
    player.timeUpdateEventInterval = 0.25;
    player.staysActiveInBackground = true;
    return player;
  });
  miniPlayerTrackRef.current = miniPlayerTrack;

  const attachDownloadTask = (item: Download, task: BackgroundDownloadTask) => {
    downloadTasksRef.current.set(item.id, task);
    task.progress(({ bytesDownloaded, bytesTotal }) => {
      setDownloads((rows) => rows.map((row) => row.id === item.id ? {
        ...row,
        status: task.state === "PAUSED" ? "paused" : "active",
        bytesWritten: bytesDownloaded,
        totalBytes: bytesTotal > 0 ? bytesTotal : row.totalBytes,
        progress: bytesTotal > 0 ? Math.min(99, Math.floor((bytesDownloaded / bytesTotal) * 100)) : row.progress
      } : row));
    }).done(({ location, bytesDownloaded, bytesTotal }) => {
      const fileUri = location.startsWith("file://") ? location : `file://${location}`;
      setDownloads((rows) => rows.map((row) => row.id === item.id ? {
        ...row,
        fileUri,
        bytesWritten: bytesDownloaded,
        totalBytes: bytesTotal > 0 ? bytesTotal : bytesDownloaded,
        progress: 100,
        status: "completed",
        error: undefined,
        video: { ...row.video, localFileUri: fileUri, localFileType: row.format.type }
      } : row));
      downloadTasksRef.current.delete(item.id);
      void completeHandler(task.id)?.catch((error) => logPlayer("download completion acknowledgement failed", { id: item.id, error: String(error) }));
    }).error(({ error, errorCode }) => {
      setDownloads((rows) => rows.map((row) => row.id === item.id ? {
        ...row,
        status: "failed",
        error: `${error}${errorCode ? ` (${errorCode})` : ""}`
      } : row));
      downloadTasksRef.current.delete(item.id);
      void completeHandler(task.id)?.catch((completionError) => logPlayer("download error acknowledgement failed", { id: item.id, error: String(completionError) }));
    });
  };

  useEffect(() => {
    return () => {
      soundRef.current?.clearLockScreenControls();
      soundRef.current?.remove();
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    let existingTasks: Promise<BackgroundDownloadTask[]>;
    try {
      setConfig({ progressInterval: 1000, progressMinBytes: 0, maxParallelDownloads: 2 });
      existingTasks = getExistingDownloadTasks();
    } catch {
      existingTasks = Promise.resolve([]);
    }
    Promise.all([
      readDownloadManifest<Download>(),
      existingTasks.catch(() => [])
    ]).then(async ([stored, tasks]) => {
      const taskById = new Map(tasks.map((task) => [task.id, task]));
      const recovered: Download[] = [];
      for (const task of tasks) {
        const metadata = task.metadata.downloadRecord as Download | undefined;
        const record = stored.find((item) => item.id === task.id) || metadata;
        if (!record) continue;
        if (task.state !== "DONE" && !hasVerifiedDownload(record.video)) {
          task.stop();
          recovered.push({
            ...record,
            status: "failed",
            error: "Transfer stopped: YouTube and unverified sources cannot be downloaded."
          });
          continue;
        }
        if (task.state === "DONE") {
          const fileUri = record.fileUri.startsWith("file://") ? record.fileUri : `file://${record.fileUri}`;
          recovered.push({ ...record, fileUri, bytesWritten: task.bytesDownloaded, totalBytes: task.bytesTotal, progress: 100, status: "completed", video: { ...record.video, localFileUri: fileUri, localFileType: record.format.type } });
        } else {
          const current = { ...record, status: task.state === "PAUSED" ? "paused" as const : "active" as const, bytesWritten: task.bytesDownloaded, totalBytes: task.bytesTotal > 0 ? task.bytesTotal : record.totalBytes };
          recovered.push(current);
          attachDownloadTask(current, task);
        }
      }
      for (const item of stored) {
        if (taskById.has(item.id)) continue;
        const file = new File(item.fileUri);
        if ((item.status === "completed" || (item.totalBytes > 0 && item.bytesWritten >= item.totalBytes)) && file.exists) {
          recovered.push({ ...item, status: "completed", progress: 100, video: { ...item.video, localFileUri: item.fileUri, localFileType: item.format.type } });
        } else if (item.status !== "failed") {
          recovered.push({ ...item, status: "failed", error: "Transfer stopped. Retry to continue downloading." });
        } else {
          recovered.push(item);
        }
      }
      if (cancelled) return;
      setDownloads(recovered);
      setDownloadsLoaded(true);
    }).catch(() => setDownloadsLoaded(true));
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    if (!downloadsLoaded) return;
    const timer = setTimeout(() => {
      writeDownloadManifest(downloads).catch((error) => logPlayer("download manifest save failed", { error: String(error) }));
    }, 400);
    return () => clearTimeout(timer);
  }, [downloads, downloadsLoaded]);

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
    setAudioModeAsync({ playsInSilentMode: true, shouldPlayInBackground: true, interruptionMode: "doNotMix" }).catch(() => undefined);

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

  const miniAudioProgress = audioDurationMillis > 0
    ? Math.min(1, Math.max(0, audioPositionMillis / audioDurationMillis))
    : audioProgress;
  const visibleMiniPlayer = playbackMode === "audio" ? miniPlayerTrack : null;

  const startDownload = async (video: Video, format: NovaDownloadFormat) => {
    if (!hasVerifiedDownload(video) || !downloadFormatsFor(video).some((item) => item.formatId === format.formatId)) {
      throw new Error("Downloads are available only for non-YouTube sources with verified rights.");
    }
    const id = `${video.id}-${format.formatId}`;
    const existing = downloads.find((item) => item.id === id);
    if (existing?.status === "completed") return;
    const safeId = id.replace(/[^A-Za-z0-9_-]/g, "_");
    const filename = `${safeId}.${format.ext}`;
    const fileUri = new File(Paths.document, filename).uri;
    const record: Download = {
      id,
      video,
      format,
      fileUri,
      bytesWritten: 0,
      totalBytes: format.filesize || 0,
      progress: 0,
      status: "active"
    };
    setDownloads((rows) => [record, ...rows.filter((row) => row.id !== id)]);
    const task = createDownloadTask({
      id,
      url: format.downloadUrl as string,
      destination: `${directories.documents}/${filename}`,
      maxRedirects: 3,
      metadata: { downloadRecord: record }
    });
    attachDownloadTask(record, task);
    task.start();
  };

  const pauseDownload = async (item: Download) => {
    const task = downloadTasksRef.current.get(item.id);
    if (!task) return;
    try {
      await task.pause();
      setDownloads((rows) => rows.map((row) => row.id === item.id ? { ...row, status: "paused" } : row));
    } catch (error) {
      setDownloads((rows) => rows.map((row) => row.id === item.id ? { ...row, error: String(error) } : row));
    }
  };

  const resumeDownload = (item: Download) => {
    if (!hasVerifiedDownload(item.video)) {
      downloadTasksRef.current.get(item.id)?.stop();
      downloadTasksRef.current.delete(item.id);
      setDownloads((rows) => rows.map((row) => row.id === item.id ? {
        ...row,
        status: "failed",
        error: "Downloads require a verified non-YouTube source license."
      } : row));
      return;
    }
    const task = downloadTasksRef.current.get(item.id);
    if (task) {
      task.resume().catch((error) => setDownloads((rows) => rows.map((row) => row.id === item.id ? { ...row, error: String(error) } : row)));
    } else {
      startDownload(item.video, item.format).catch((error) => {
        setDownloads((rows) => rows.map((row) => row.id === item.id ? { ...row, status: "failed", error: String(error) } : row));
      });
    }
  };

  const cancelDownload = (item: Download) => {
    const task = downloadTasksRef.current.get(item.id);
    if (task) {
      void task.stop();
      downloadTasksRef.current.delete(item.id);
    }
    try {
      const file = new File(item.fileUri);
      if (file.exists) file.delete();
    } catch {
      // The manifest entry is still removed if a partial file cannot be deleted.
    }
    setDownloads((rows) => rows.filter((row) => row.id !== item.id));
  };

  const handleDownload = async (video: Video, format: NovaDownloadFormat) => {
    await startDownload(video, format);
  };

  const detailsContent = (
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
      onPlay={() => selectedVideo.localFileType === "audio" ? playAudio() : startPlayback()}
      onFullscreen={() => setScreen("videoPlayer")}
      onAudio={() => playAudio()}
      onDownload={handleDownload}
      onFavorite={() => toggleFavorite()}
      onActions={() => setShowActions(true)}
      onOpenSuggestion={openDetails}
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
      onBack={() => setScreen("tabs")}
      onCommitSearch={commitSearch}
      onOpen={openDetails}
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
      {activeTab === "downloads" && (
        <DownloadsScreen
          downloads={downloads}
          onOpen={openDetails}
          onPause={pauseDownload}
          onResume={resumeDownload}
          onCancel={cancelDownload}
        />
      )}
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
        <View
          pointerEvents={screen === "details" || videoMiniActive ? "auto" : "none"}
          style={screen === "details" ? styles.detailsHost : videoMiniActive ? (youtubeIdForVideo(selectedVideo) ? styles.youtubeMiniHost : styles.videoMiniHost) : pipActive ? styles.pipHost : styles.inactiveDetailsHost}
        >
          {detailsContent}
        </View>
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
  children
}: {
  activeTab: TabKey;
  setActiveTab: (tab: TabKey) => void;
  children: React.ReactNode;
}) {
  return (
    <SafeAreaView style={styles.safe} edges={["left", "right", "bottom"]}>
      <View style={styles.main}>{children}</View>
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
  onDownload,
  onFavorite,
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
  hostVisible,
  screenActive,
  onPiPStart,
  onPiPStop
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
  onDownload: (video: Video, format: NovaDownloadFormat) => Promise<void>;
  onFavorite: () => void;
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
  const playingRef = useRef(false);
  const resumeAppliedRef = useRef(false);
  const [showFormats, setShowFormats] = useState(false);
  const [downloadNotice, setDownloadNotice] = useState<string | null>(null);
  const [pipUnavailable, setPipUnavailable] = useState(false);
  const [youtubeError, setYoutubeError] = useState<string | null>(null);
  const [youtubeBufferingState, setYoutubeBufferingState] = useState(false);
  const [overlayVisible, setOverlayVisible] = useState(true);
  const [isPlaying, setIsPlaying] = useState(false);
  const [hasStarted, setHasStarted] = useState(false);
  const [hasEnded, setHasEnded] = useState(false);
  const [positionMillis, setPositionMillis] = useState(0);
  const [durationMillis, setDurationMillis] = useState(0);
  const { streamError, buffering, onStatus } = useInlineStream(video, videoPlayer);
  const formats = downloadFormatsFor(video);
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
  const showPlayerChrome = !compactVideo && inlineVideo && hasStarted && !showLoading && !playerError && overlayVisible;
  const showYoutubeSeekControls = isYoutubeVideo && !compactVideo && inlineVideo && hasStarted && !showLoading && !playerError && overlayVisible;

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
      setPipUnavailable(true);
      onPiPUnavailable();
      return;
    }
    try {
      const view = videoViewRef.current;
      if (!view) throw new Error("The video surface is not mounted");
      await view.startPictureInPicture();
      setPipUnavailable(false);
      onPiPStart();
      onBack();
    } catch (error) {
      logPlayer("PiP unavailable; switching to NOVA video mini-player", { id: video.id, error: String(error) });
      setPipUnavailable(true);
      onPiPUnavailable();
    }
  }, [videoMode, onBack, hasStarted, videoPlayer, onPiPStart, onPiPUnavailable, video.id, isYoutubeVideo]);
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

  function onVideoStatus() {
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
  }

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
  }, [videoPlayer, video.id]);

  useEffect(() => {
    setShowFormats(false);
    setDownloadNotice(null);
    setPipUnavailable(false);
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
  }, [video.id, video.streamUrl]);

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
          <View style={[styles.inlineStage, compactVideo && isYoutubeVideo ? styles.youtubeMiniStage : null]}>
            {inlineVideo && isYoutubeVideo && hostVisible && youtubeId ? (
              <YouTubeEmbed
                ref={youtubeRef}
                videoId={youtubeId}
                playing={youtubePlaying}
                startPositionMillis={resumePositionMillis}
                width={compactVideo ? 230 : windowWidth}
                height={compactVideo ? 230 : Math.round(windowWidth * 9 / 16)}
                style={compactVideo ? styles.youtubeMiniFrame : StyleSheet.absoluteFill}
                onStateChange={handleYoutubeStateChange}
                onPositionChange={handleYoutubePosition}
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
                {pipUnavailable ? (
                  <View style={styles.inlinePlayHit}>
                    <Text style={styles.inlinePlayerStatus}>Picture in Picture is unavailable. Playback is still active here.</Text>
                    <Pressable style={styles.inlineRetryButton} onPress={() => setPipUnavailable(false)}>
                      <Text style={styles.inlineRetryText}>Continue watching</Text>
                    </Pressable>
                  </View>
                ) : playerError ? (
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
                style={styles.compactVideoTap}
                onPress={onOpenCompactVideo}
                accessibilityRole="button"
                accessibilityLabel={`Return to ${video.title}`}
              >
                <View style={styles.compactVideoLabel} pointerEvents="none">
                  <Ionicons name="expand-outline" size={13} color={theme.text} />
                  <Text numberOfLines={1} style={styles.compactVideoLabelText}>Mini video · Tap to return</Text>
                </View>
              </Pressable>
            ) : null}
            {showLoading ? (
              <View style={[styles.inlinePlayHit, styles.inlineLoadingOverlay]} pointerEvents="none">
                <ActivityIndicator size="large" color={theme.primary2} />
                <Text style={styles.inlinePlayerStatus}>Loading video...</Text>
              </View>
            ) : null}
            {inlineVideo && !showLoading && !overlayVisible ? (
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
            {showYoutubeSeekControls ? (
              <View style={styles.inlinePlaybackCluster}>
                <PlayerGlassButton
                  icon="play-back"
                  badge="30"
                  size={48}
                  iconSize={20}
                  accessibilityLabel="Back 30 seconds"
                  onPress={() => seekInlineVideo(-30000)}
                />
                <PlayerGlassButton
                  icon="play-forward"
                  badge="30"
                  size={48}
                  iconSize={20}
                  accessibilityLabel="Forward 30 seconds"
                  disabled={durationMillis <= 0}
                  onPress={() => seekInlineVideo(30000)}
                />
              </View>
            ) : null}
            {showProgress ? (
              <View style={styles.inlineProgressWrap} pointerEvents="none">
                <ProgressBar value={progress} />
              </View>
            ) : null}
            {showPlayerChrome ? (
              <View style={styles.inlineChrome}>
                <PlayerGlassButton icon="chevron-back" size={42} iconSize={19} accessibilityLabel="Back" onPress={handleDetailsBack} />
                <PlayerGlassButton icon="scan-outline" size={42} iconSize={19} accessibilityLabel="Fullscreen" onPress={onFullscreen} />
              </View>
            ) : null}
            {playbackMode === "audio" ? (
              <View style={styles.inlineChrome}>
                <PlayerGlassButton icon="chevron-back" size={42} iconSize={19} accessibilityLabel="Back" onPress={handleDetailsBack} />
              </View>
            ) : null}
            {playerError && !showLoading ? (
              <View style={styles.inlineChrome}>
                <PlayerGlassButton icon="chevron-back" size={42} iconSize={19} accessibilityLabel="Back" onPress={handleDetailsBack} />
              </View>
            ) : null}
          </View>
        </View>
        {!compactVideo ? <View style={styles.detailBody}>
          {pipUnavailable && inlineVideo ? <InlineStatus icon="alert-circle-outline" text="Picture in Picture is unavailable. Playback is still active here." /> : null}
          {loading && <InlineStatus icon="sync-outline" text="Loading video details..." />}
          {audioError ? <InlineStatus icon="alert-circle-outline" text={audioError} /> : null}
          {downloadNotice ? <InlineStatus icon="download-outline" text={downloadNotice} /> : null}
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
            {(video.sourceType === "rss-podcast" && video.audioUrl || video.localFileType === "audio" && video.localFileUri) ? (
              <RoundAction icon="musical-notes-outline" label="Audio" onPress={onAudio} />
            ) : null}
            {formats.length > 0 ? <RoundAction icon="download-outline" label="Download" onPress={() => setShowFormats(true)} /> : null}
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
        </View> : null}
      </ScrollView>
      <Modal visible={showFormats} transparent animationType="slide" onRequestClose={() => setShowFormats(false)}>
        <Pressable style={styles.sheetBackdrop} onPress={() => setShowFormats(false)}>
          <Pressable style={styles.formatSheet} onPress={() => undefined}>
            <View style={styles.sheetHandle} />
            <Text style={styles.sheetTitle}>Download</Text>
            <Text style={styles.sheetCopy}>Choose a format to save from this explicitly authorized source.</Text>
            {formats.length === 0 ? <InlineStatus icon="lock-closed-outline" text="No authorized downloadable formats for this item." /> : null}
            {formats.map((format) => (
              <Pressable
                key={format.formatId}
                style={styles.sheetRow}
                onPress={async () => {
                  try {
                    await onDownload(video, format);
                    setDownloadNotice("Download started. Progress is shown in Downloads.");
                    setShowFormats(false);
                  } catch (error) {
                    setDownloadNotice(error instanceof Error ? error.message : "Unable to start download.");
                  }
                }}
              >
                <View style={styles.formatIcon}>
                  <Ionicons name={format.type === "audio" ? "musical-notes-outline" : "videocam-outline"} size={18} color="#fff" />
                </View>
                <View style={styles.resultCopy}>
                  <Text style={styles.resultTitle}>{downloadRowTitle(format)}</Text>
                  <Text style={styles.videoMeta}>{downloadRowMeta(format)}</Text>
                </View>
                <Ionicons name="download-outline" size={18} color={theme.primary} />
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
  videoPlayer,
  youtubePlaying,
  resumePositionMillis,
  onYoutubePlayingChange,
  onPlaybackPositionChange,
  onBack,
  onPiPUnavailable,
  onPiPStart,
  onPiPStop,
  onAudio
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
  onAudio: () => void;
}) {
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const videoViewRef = useRef<VideoView>(null);
  const [pipUnavailable, setPipUnavailable] = useState(false);
  const youtubeId = youtubeIdForVideo(video);
  const isYoutubeVideo = Boolean(youtubeId);
  const hasStream = Boolean(video.streamUrl) && video.playbackKind === "video";
  const { streamError, buffering } = useInlineStream(video, videoPlayer);

  const requestBack = useCallback(async () => {
    if (isYoutubeVideo || !hasStream || videoPlayer.status !== "readyToPlay" || !isPictureInPictureSupported()) {
      setPipUnavailable(true);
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
      setPipUnavailable(true);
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
              if (state === PLAYER_STATES.PLAYING) onYoutubePlayingChange(true);
              else if (state === PLAYER_STATES.PAUSED || state === PLAYER_STATES.ENDED) onYoutubePlayingChange(false);
            }}
            onPositionChange={(position) => onPlaybackPositionChange(position)}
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
        {pipUnavailable ? <View style={styles.playerError}><Text style={styles.playerErrorText}>Picture in Picture is unavailable. Playback is still active here.</Text></View> : null}
        <View style={styles.floatingTop}>
          <IconCircle icon="chevron-back" onPress={requestBack} />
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
  onOpen,
  onPause,
  onResume,
  onCancel
}: {
  downloads: Download[];
  onOpen: (video: Video) => void;
  onPause: (item: Download) => void;
  onResume: (item: Download) => void;
  onCancel: (item: Download) => void;
}) {
  const active = downloads.filter((item) => item.status === "active");
  const paused = downloads.filter((item) => item.status === "paused");
  const completed = downloads.filter((item) => item.status === "completed");
  const failed = downloads.filter((item) => item.status === "failed");
  const inProgress = [...active, ...paused, ...failed];
  const storedBytes = completed.reduce((sum, item) => sum + (item.bytesWritten || 0), 0);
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
            <Text style={styles.videoMeta}>{formatBytes(storedBytes)} stored · {formatBytes(Paths.availableDiskSpace)} free</Text>
          </View>
          <ProgressBar value={storedBytes + Paths.availableDiskSpace > 0 ? (storedBytes / (storedBytes + Paths.availableDiskSpace)) * 100 : 0} />
        </View>
        <Text style={styles.screenTitleSmall}>Active downloads</Text>
        {inProgress.length === 0 ? <InlineStatus icon="download-outline" text="No active downloads." /> : null}
        {inProgress.map((item) => (
          <DownloadCard
            key={item.id}
            item={item}
            onOpen={onOpen}
            onToggle={() => item.status === "active" ? onPause(item) : onResume(item)}
            onCancel={() => onCancel(item)}
          />
        ))}
        <Text style={styles.screenTitleSmall}>Completed</Text>
        {completed.map((item) => (
          <Pressable key={item.id} onPress={() => onOpen(item.video)}>
            <ResultMini video={item.video} meta={`${downloadRowTitle(item.format)} · ${formatBytes(item.bytesWritten)}`} completed />
          </Pressable>
        ))}
        {completed.length === 0 ? <InlineStatus icon="checkmark-circle-outline" text="Completed downloads will appear here." /> : null}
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
  onFavorite
}: {
  video: Video;
  isFavorite: boolean;
  onClose: () => void;
  onFavorite: () => void;
}) {
  return (
    <View style={styles.sheetBackdrop}>
      <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
      <BlurView intensity={34} tint="dark" style={styles.actionSheet}>
        <View style={styles.sheetHandle} />
        <ResultMini video={video} meta="4:23 · MP4 · 1080p" />
        <SheetAction icon="download-outline" label="Download Video · Coming next" disabled />
        <SheetAction icon="musical-notes-outline" label="Download MP3 · Coming next" disabled />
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
  const statusLabel = item.status === "failed" ? item.error || "Download failed" : item.status === "paused" ? "Paused" : `${item.progress}% · ${formatBytes(item.bytesWritten)}${item.totalBytes > 0 ? ` / ${formatBytes(item.totalBytes)}` : ""}`;
  const actionIcon = item.status === "failed" || item.status === "paused" ? "play" : "pause";
  return (
    <Pressable style={styles.downloadCard} onPress={item.status === "completed" ? () => onOpen(item.video) : undefined}>
      <Image source={{ uri: item.video.thumb }} style={styles.downloadThumb} />
      <View style={styles.downloadCopy}>
        <Text numberOfLines={1} style={styles.resultTitle}>{item.video.title}</Text>
        <Text style={styles.videoMeta}>{downloadRowTitle(item.format)}</Text>
        {item.status !== "failed" ? <ProgressBar value={item.progress} slim /> : null}
        <Text style={[styles.videoMeta, item.status === "failed" && styles.failedText]}>{statusLabel}</Text>
      </View>
      {item.status !== "completed" ? (
        <Pressable style={styles.pauseMini} onPress={onToggle}>
          <Ionicons name={actionIcon} size={18} color="#fff" />
        </Pressable>
      ) : null}
      <Pressable style={styles.cancelMini} onPress={onCancel}>
        <Ionicons name={item.status === "completed" ? "trash-outline" : "close"} size={18} color="#fff" />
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
  label: string;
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
    <Pressable style={({ pressed }) => [styles.roundAction, pressed && styles.roundActionPressed]} onPress={onPress}>
      <View style={[styles.roundActionIcon, active && styles.roundActionActive]}>
        <Ionicons name={icon} size={20} color="#FFFFFF" />
      </View>
      <Text style={styles.roundActionLabel}>{label}</Text>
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
    <Pressable disabled={disabled} style={[styles.sheetAction, disabled && styles.sheetActionDisabled]} onPress={onPress}>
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
  detailsHost: {
    flex: 1
  },
  videoMiniHost: {
    position: "absolute",
    right: 14,
    bottom: 76,
    width: 190,
    height: 107,
    zIndex: 30,
    elevation: 30,
    borderRadius: 14,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.24)",
    backgroundColor: "#000",
    shadowColor: "#000",
    shadowOpacity: 0.4,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 }
  },
  youtubeMiniHost: {
    position: "absolute",
    right: 14,
    bottom: 76,
    width: 230,
    height: 230,
    zIndex: 30,
    elevation: 30,
    borderRadius: 14,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.24)",
    backgroundColor: "#000",
    shadowColor: "#000",
    shadowOpacity: 0.4,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 }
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
  youtubeMiniStage: {
    aspectRatio: 1
  },
  youtubeMiniFrame: {
    alignSelf: "center"
  },
  compactVideoTap: {
    ...StyleSheet.absoluteFill,
    zIndex: 5,
    justifyContent: "flex-end",
    alignItems: "flex-start",
    padding: 6
  },
  compactVideoLabel: {
    maxWidth: "100%",
    height: 25,
    borderRadius: 12,
    paddingHorizontal: 8,
    gap: 5,
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "rgba(10,10,14,0.72)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.16)"
  },
  compactVideoLabelText: {
    color: theme.text,
    fontSize: 10,
    fontWeight: "600",
    flexShrink: 1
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
  inlineTapCatch: {
    ...StyleSheet.absoluteFill,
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
  roundActionPressed: {
    opacity: 0.72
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
