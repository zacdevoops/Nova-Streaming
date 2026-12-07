import React, { forwardRef, useCallback, useEffect, useImperativeHandle, useRef } from "react";
import YoutubePlayer, { PLAYER_STATES, YoutubeIframeRef } from "react-native-youtube-iframe";
import { StyleProp, ViewStyle } from "react-native";
import appConfig from "../../app.json";

const appIdentifier = appConfig.expo.ios.bundleIdentifier || appConfig.expo.android.package;
const youtubeBaseUrl = `https://${appIdentifier.toLowerCase()}`;

export type YouTubeEmbedHandle = {
  seekTo: (positionMillis: number) => void;
  getCurrentTime: () => Promise<number>;
};

type Props = {
  videoId: string;
  playing: boolean;
  startPositionMillis?: number;
  width: number;
  height: number;
  style?: StyleProp<ViewStyle>;
  onStateChange: (state: PLAYER_STATES) => void;
  onPositionChange: (positionMillis: number, durationMillis: number) => void;
  onInteraction?: () => void;
  onError: (message: string) => void;
};

export const YouTubeEmbed = forwardRef<YouTubeEmbedHandle, Props>(function YouTubeEmbed({
  videoId,
  playing,
  startPositionMillis = 0,
  width,
  height,
  style,
  onStateChange,
  onPositionChange,
  onInteraction,
  onError
}, forwardedRef) {
  const playerRef = useRef<YoutubeIframeRef | null>(null);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const callbacksRef = useRef({ onStateChange, onPositionChange });
  callbacksRef.current = { onStateChange, onPositionChange };

  const readPosition = useCallback(async () => {
    try {
      const [position, duration] = await Promise.all([
        playerRef.current?.getCurrentTime(),
        playerRef.current?.getDuration()
      ]);
      callbacksRef.current.onPositionChange(
        Math.max(0, Math.round((position || 0) * 1000)),
        Math.max(0, Math.round((duration || 0) * 1000))
      );
    } catch {
      // The iframe can be between states while its document is initializing.
    }
  }, []);

  const stopPolling = useCallback(() => {
    if (pollRef.current) clearInterval(pollRef.current);
    pollRef.current = null;
  }, []);

  useEffect(() => () => stopPolling(), [stopPolling]);

  useImperativeHandle(forwardedRef, () => ({
    seekTo(positionMillis) {
      playerRef.current?.seekTo(Math.max(0, positionMillis / 1000), true);
    },
    getCurrentTime() {
      return playerRef.current?.getCurrentTime() || Promise.resolve(0);
    }
  }), []);

  const handleStateChange = useCallback((state: PLAYER_STATES) => {
    callbacksRef.current.onStateChange(state);
    if (state === PLAYER_STATES.PLAYING) {
      stopPolling();
      void readPosition();
      pollRef.current = setInterval(() => void readPosition(), 1000);
    } else {
      stopPolling();
      void readPosition();
    }
  }, [readPosition, stopPolling]);

  return (
    <YoutubePlayer
      ref={playerRef}
      videoId={videoId}
      play={playing}
      width={width}
      height={height}
      onChangeState={handleStateChange}
      onError={onError}
      onReady={() => {
        if (startPositionMillis > 0) {
          playerRef.current?.seekTo(startPositionMillis / 1000, true);
        }
      }}
      initialPlayerParams={{ controls: true, start: Math.floor(startPositionMillis / 1000) }}
      useLocalHTML
      baseUrlOverride={youtubeBaseUrl}
      viewContainerStyle={style}
      webViewProps={{
        allowsInlineMediaPlayback: true,
        javaScriptEnabled: true,
        mediaPlaybackRequiresUserAction: false,
        scrollEnabled: false,
        bounces: false,
        onTouchStart: onInteraction
      }}
    />
  );
});
