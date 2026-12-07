import { LinearGradient } from "expo-linear-gradient";
import React from "react";
import { Ionicons } from "@expo/vector-icons";
import { Image, Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { theme } from "../theme";
import { GlassIconButton } from "./GlassIconButton";

export type HeroMediaItem = {
  id: string;
  title: string;
  channel: string;
  views?: string;
  duration?: string;
  thumb: string;
  hero?: string;
  live?: boolean;
};

type HeroMediaCardProps = {
  item: HeroMediaItem;
  badge: string;
  dots: number;
  activeDot: number;
  onPlay: () => void;
  onSearch: () => void;
  onDotPress?: (index: number) => void;
};

export function HeroMediaCard({
  item,
  badge,
  dots,
  activeDot,
  onPlay,
  onSearch,
  onDotPress
}: HeroMediaCardProps) {
  const insets = useSafeAreaInsets();

  return (
    <View style={styles.hero}>
      <Image source={{ uri: item.thumb || item.hero }} style={styles.image} resizeMode="cover" pointerEvents="none" />
      <LinearGradient
        colors={["rgba(5,5,6,0.38)", "rgba(5,5,6,0.08)", "rgba(5,5,6,0.22)", "rgba(5,5,6,0.92)"]}
        locations={[0, 0.22, 0.52, 1]}
        style={StyleSheet.absoluteFill}
        pointerEvents="none"
      />
      <Pressable
        onPress={onPlay}
        style={StyleSheet.absoluteFill}
        accessibilityRole="button"
        accessibilityLabel={`Play ${item.title}`}
        accessibilityHint="Starts video playback"
      />
      <Pressable
        onPress={onPlay}
        style={styles.playButton}
        accessibilityRole="button"
        accessibilityLabel={`Play ${item.title}`}
        accessibilityHint="Starts video playback"
      >
        <Ionicons name="play" size={25} color={theme.text} />
      </Pressable>
      <View style={[styles.actions, { top: insets.top + 8 }]}>
        <GlassIconButton
          icon="search"
          onPress={onSearch}
          accessibilityLabel="Search"
        />
      </View>
      <View style={styles.copy} pointerEvents="box-none">
        <View style={styles.badge}>
          <Text style={styles.badgeText}>{badge}</Text>
        </View>
        <Text numberOfLines={2} style={styles.title}>{item.title}</Text>
        <Text numberOfLines={1} style={styles.channel}>{item.channel}</Text>
        {dots > 1 ? (
          <View style={styles.dots}>
            {Array.from({ length: dots }).map((_, index) => (
              <Pressable
                key={`hero-dot-${index}`}
                onPress={() => onDotPress?.(index)}
                style={styles.dotTouch}
                accessibilityRole="button"
                accessibilityLabel={`Show featured video ${index + 1}`}
                accessibilityState={{ selected: index === activeDot }}
              >
                <View style={[styles.dot, index === activeDot && styles.dotActive]} />
              </Pressable>
            ))}
          </View>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  hero: {
    width: "100%",
    height: 390,
    overflow: "hidden",
    backgroundColor: theme.bg,
    borderBottomLeftRadius: 24,
    borderBottomRightRadius: 24
  },
  image: {
    position: "absolute",
    left: 0,
    right: 0,
    top: -18,
    width: "100%",
    height: "112%"
  },
  actions: {
    position: "absolute",
    right: 16,
    zIndex: 3,
    alignItems: "center"
  },
  playButton: {
    position: "absolute",
    top: "40%",
    alignSelf: "center",
    zIndex: 2,
    width: 58,
    height: 58,
    borderRadius: 29,
    alignItems: "center",
    justifyContent: "center",
    paddingLeft: 3,
    backgroundColor: "rgba(14,13,11,0.58)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.28)"
  },
  copy: {
    position: "absolute",
    left: 24,
    right: 24,
    bottom: 12,
    zIndex: 2
  },
  badge: {
    alignSelf: "flex-start",
    height: 30,
    borderRadius: theme.radiusPill,
    paddingHorizontal: 12,
    justifyContent: "center",
    backgroundColor: "rgba(0,0,0,0.5)",
    borderWidth: 1,
    borderColor: "rgba(215,180,90,0.28)"
  },
  badgeText: {
    color: theme.primary2,
    fontSize: 12,
    fontWeight: "800"
  },
  title: {
    color: theme.text,
    fontSize: 32,
    lineHeight: 36,
    fontWeight: "800",
    marginTop: 10
  },
  channel: {
    color: "rgba(245,243,234,0.78)",
    fontSize: 16,
    fontWeight: "500",
    marginTop: 8
  },
  dots: {
    flexDirection: "row",
    justifyContent: "center",
    gap: 0,
    marginTop: 10
  },
  dotTouch: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center"
  },
  dot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: "rgba(255,255,255,0.24)"
  },
  dotActive: {
    backgroundColor: theme.primary2
  }
});
