import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import React from "react";
import { Image, Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { theme } from "../theme";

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
  onOpen: () => void;
  onSearch: () => void;
  onSettings: () => void;
  onDotPress?: (index: number) => void;
};

export function HeroMediaCard({
  item,
  badge,
  dots,
  activeDot,
  onOpen,
  onSearch,
  onSettings,
  onDotPress
}: HeroMediaCardProps) {
  const insets = useSafeAreaInsets();

  return (
    <Pressable onPress={onOpen} style={styles.hero}>
      <Image source={{ uri: item.thumb || item.hero }} style={styles.image} resizeMode="cover" />
      <LinearGradient
        colors={["rgba(5,5,6,0.38)", "rgba(5,5,6,0.08)", "rgba(5,5,6,0.22)", "rgba(5,5,6,0.92)"]}
        locations={[0, 0.22, 0.52, 1]}
        style={StyleSheet.absoluteFill}
      />
      <View style={[styles.actions, { top: insets.top + 8 }]} pointerEvents="box-none">
        <OverlayIcon icon="search" onPress={onSearch} />
        <OverlayIcon icon="settings-outline" onPress={onSettings} />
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
                style={[styles.dot, index === activeDot && styles.dotActive]}
              />
            ))}
          </View>
        ) : null}
      </View>
    </Pressable>
  );
}

function OverlayIcon({ icon, onPress }: { icon: keyof typeof Ionicons.glyphMap; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.overlayButton, { opacity: pressed ? 0.75 : 1 }]}>
      <Ionicons name={icon} size={18} color={theme.text} />
    </Pressable>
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
    zIndex: 2,
    alignItems: "center",
    gap: 10
  },
  overlayButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(5,5,6,0.42)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.12)"
  },
  copy: {
    position: "absolute",
    left: 24,
    right: 24,
    bottom: 12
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
    gap: 7,
    marginTop: 10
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
