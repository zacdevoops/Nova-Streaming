import { Ionicons } from "@expo/vector-icons";
import { BlurView } from "expo-blur";
import { LinearGradient } from "expo-linear-gradient";
import React from "react";
import { DimensionValue, Image, Pressable, StyleSheet, Text, View } from "react-native";
import { theme } from "../theme";

type MiniPlayerBarProps = {
  title: string;
  channel: string;
  thumb: string;
  progress?: number;
  playing?: boolean;
  bottom?: number;
  onPress: () => void;
  onPlayPress?: () => void;
};

function clampProgress(value?: number) {
  if (value == null || Number.isNaN(value)) return 0;
  return Math.min(1, Math.max(0, value));
}

export function MiniPlayerBar({
  title,
  channel,
  thumb,
  progress = 0,
  playing = true,
  bottom = 64,
  onPress,
  onPlayPress
}: MiniPlayerBarProps) {
  const fillWidth = `${clampProgress(progress) * 100}%` as DimensionValue;
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.wrap, { bottom, opacity: pressed ? 0.92 : 1 }]}>
      <BlurView intensity={28} tint="dark" style={styles.bar}>
        <Image source={{ uri: thumb }} style={styles.thumb} />
        <View style={styles.copy}>
          <Text numberOfLines={1} style={styles.title}>{title}</Text>
          <Text numberOfLines={1} style={styles.channel}>{channel}</Text>
          <View style={styles.track}>
            <LinearGradient colors={[theme.goldSoft, theme.primary]} style={[styles.fill, { width: fillWidth }]} />
          </View>
        </View>
        <Pressable onPress={onPlayPress || onPress} hitSlop={8} style={styles.play}>
          <Ionicons name={playing ? "pause" : "play"} size={16} color={theme.text} />
        </Pressable>
      </BlurView>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: "absolute",
    left: 12,
    right: 12,
    bottom: 64
  },
  bar: {
    height: 68,
    borderRadius: theme.radiusMini,
    paddingHorizontal: 10,
    overflow: "hidden",
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: theme.mini,
    borderWidth: 1,
    borderColor: theme.border
  },
  thumb: {
    width: 46,
    height: 46,
    borderRadius: 10,
    backgroundColor: theme.elevated
  },
  copy: {
    flex: 1,
    minWidth: 0
  },
  title: {
    color: theme.text,
    fontSize: 14,
    fontWeight: "600"
  },
  channel: {
    color: theme.muted,
    fontSize: 12,
    marginTop: 2
  },
  track: {
    height: 2,
    borderRadius: 1,
    overflow: "hidden",
    backgroundColor: "rgba(255,255,255,0.14)",
    marginTop: 7
  },
  fill: {
    height: "100%",
    borderRadius: 1
  },
  play: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: theme.elevated
  }
});
