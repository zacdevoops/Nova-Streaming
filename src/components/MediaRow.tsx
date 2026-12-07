import { Ionicons } from "@expo/vector-icons";
import React from "react";
import { Image, Pressable, StyleSheet, Text, View } from "react-native";
import { theme } from "../theme";

export type MediaRowItem = {
  id: string;
  title: string;
  channel: string;
  views?: string;
  duration?: string;
  thumb: string;
  live?: boolean;
  category?: string;
};

type MediaRowProps = {
  item: MediaRowItem;
  onPress: () => void;
  onPlay?: () => void;
  badge?: string;
};

export function MediaRow({ item, onPress, onPlay, badge }: MediaRowProps) {
  const meta = [item.channel, item.duration, item.views].filter(Boolean).join(" · ");

  return (
    <View style={styles.row}>
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={`${item.title}${meta ? `, ${meta}` : ""}`}
        accessibilityHint="Opens video details"
        style={({ pressed }) => [styles.openArea, { opacity: pressed ? 0.78 : 1 }]}
      >
        <View style={styles.thumbWrap}>
          <Image source={{ uri: item.thumb }} style={styles.thumb} />
          {item.duration ? (
            <View style={styles.duration}>
              <Text style={styles.durationText}>{item.duration}</Text>
            </View>
          ) : null}
        </View>
        <View style={styles.copy}>
          {badge ? <Text style={styles.badge}>{badge}</Text> : null}
          <Text numberOfLines={2} style={styles.title}>{item.title}</Text>
          <Text numberOfLines={1} style={styles.meta}>{meta}</Text>
        </View>
      </Pressable>
      {onPlay ? (
        <Pressable
          onPress={onPlay}
          accessibilityRole="button"
          accessibilityLabel={`Play ${item.title}`}
          style={({ pressed }) => [styles.play, { opacity: pressed ? 0.7 : 1 }]}
        >
          <Ionicons name="play" size={13} color={theme.text} />
        </Pressable>
      ) : (
        <View style={styles.rowChevron} pointerEvents="none">
          <Ionicons name="chevron-forward" size={18} color={theme.textMuted} />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: 96,
    borderRadius: theme.radiusCard,
    padding: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: theme.card,
    borderWidth: 1,
    borderColor: theme.border
  },
  openArea: {
    flex: 1,
    minWidth: 0,
    flexDirection: "row",
    alignItems: "center",
    gap: 12
  },
  thumbWrap: {
    width: 128,
    height: 72,
    borderRadius: 12,
    overflow: "hidden",
    backgroundColor: theme.elevated
  },
  thumb: {
    width: "100%",
    height: "100%"
  },
  duration: {
    position: "absolute",
    right: 6,
    bottom: 6,
    borderRadius: 6,
    paddingHorizontal: 5,
    paddingVertical: 2,
    backgroundColor: "rgba(0,0,0,0.72)"
  },
  durationText: {
    color: theme.text,
    fontSize: 10,
    fontWeight: "700"
  },
  copy: {
    flex: 1,
    minWidth: 0
  },
  badge: {
    color: theme.primary2,
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 0.4,
    marginBottom: 3,
    textTransform: "uppercase"
  },
  title: {
    color: theme.text,
    fontSize: 16,
    lineHeight: 20,
    fontWeight: "600"
  },
  meta: {
    color: theme.muted,
    fontSize: 13,
    marginTop: 4
  },
  play: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: theme.elevated
  },
  rowChevron: {
    width: 24,
    alignItems: "center",
    justifyContent: "center"
  }
});
