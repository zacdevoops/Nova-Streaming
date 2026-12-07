import { Ionicons } from "@expo/vector-icons";
import { BlurView } from "expo-blur";
import React from "react";
import { GestureResponderEvent, Pressable, StyleSheet, Text, View } from "react-native";
import { theme } from "../theme";

export type GlassIconButtonVariant = "default" | "primary" | "small" | "large";

type GlassIconButtonProps = {
  icon: keyof typeof Ionicons.glyphMap;
  size?: number;
  iconSize?: number;
  onPress?: (event: GestureResponderEvent) => void;
  disabled?: boolean;
  variant?: GlassIconButtonVariant;
  badge?: string;
  accessibilityLabel?: string;
};

const variantSizes: Record<GlassIconButtonVariant, number> = {
  default: 44,
  primary: 58,
  small: 44,
  large: 58
};

const iconAccessibilityLabels: Partial<Record<keyof typeof Ionicons.glyphMap, string>> = {
  search: "Search",
  "chevron-back": "Back",
  "chevron-forward": "Open",
  close: "Close",
  settings: "Settings",
  "settings-outline": "Settings",
  play: "Play",
  pause: "Pause",
  "ellipsis-horizontal": "More options",
  "ellipsis-vertical": "More options"
};

export function GlassIconButton({
  icon,
  size,
  iconSize,
  onPress,
  disabled = false,
  variant = "default",
  badge,
  accessibilityLabel
}: GlassIconButtonProps) {
  const resolvedSize = size ?? variantSizes[variant];
  const resolvedIconSize = iconSize ?? (resolvedSize >= 56 ? 27 : resolvedSize <= 42 ? 17 : 19);
  const primary = variant === "primary";

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel || iconAccessibilityLabels[icon] || icon.replace(/-/g, " ")}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.shadow,
        {
          width: resolvedSize,
          height: resolvedSize,
          borderRadius: resolvedSize / 2,
          opacity: disabled ? 0.45 : pressed ? 0.75 : 1,
          transform: [{ scale: pressed && !disabled ? 0.97 : 1 }],
          shadowOpacity: disabled ? 0 : 0.35,
          elevation: disabled ? 0 : 8
        }
      ]}
    >
      <BlurView
        intensity={primary ? 48 : 40}
        tint="dark"
        style={[styles.blur, { borderRadius: resolvedSize / 2 }]}
      >
        <View style={[styles.glass, primary && styles.glassPrimary]}>
          <View style={styles.highlight} pointerEvents="none" />
          <Ionicons name={icon} size={resolvedIconSize} color={theme.text} />
          {badge ? <Text style={styles.badge}>{badge}</Text> : null}
        </View>
      </BlurView>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  shadow: {
    shadowColor: "#000",
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 }
  },
  blur: {
    flex: 1,
    overflow: "hidden"
  },
  glass: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
    backgroundColor: "rgba(18,18,22,0.55)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.14)"
  },
  glassPrimary: {
    backgroundColor: "rgba(112,77,22,0.62)",
    borderColor: "rgba(240,201,120,0.42)"
  },
  highlight: {
    position: "absolute",
    top: 1,
    left: "20%",
    right: "20%",
    height: 1,
    backgroundColor: "rgba(255,255,255,0.3)"
  },
  badge: {
    position: "absolute",
    color: theme.text,
    fontSize: 9,
    fontWeight: "900"
  }
});
