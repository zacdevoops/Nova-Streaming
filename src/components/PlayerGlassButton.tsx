import { Ionicons } from "@expo/vector-icons";
import { BlurView } from "expo-blur";
import React from "react";
import { GestureResponderEvent, Pressable, StyleSheet, Text, View } from "react-native";

type PlayerGlassButtonProps = {
  icon: keyof typeof Ionicons.glyphMap;
  size?: number;
  iconSize?: number;
  badge?: string;
  disabled?: boolean;
  accessibilityLabel: string;
  onPress?: (event: GestureResponderEvent) => void;
};

export function PlayerGlassButton({
  icon,
  size = 48,
  iconSize = 21,
  badge,
  disabled = false,
  accessibilityLabel,
  onPress
}: PlayerGlassButtonProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.shadow,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          opacity: disabled ? 0.42 : pressed ? 0.76 : 1,
          transform: [{ scale: pressed && !disabled ? 0.97 : 1 }],
          shadowOpacity: disabled ? 0 : 0.35
        }
      ]}
    >
      <BlurView intensity={48} tint="dark" style={[styles.blur, { borderRadius: size / 2 }]}>
        <View style={styles.glass}>
          <View style={styles.topHighlight} pointerEvents="none" />
          <Ionicons name={icon} size={iconSize} color="#FFFFFF" />
          {badge ? <Text style={styles.badge}>{badge}</Text> : null}
        </View>
      </BlurView>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  shadow: {
    shadowColor: "#000000",
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 10 },
    elevation: 8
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
    backgroundColor: "rgba(10,10,14,0.38)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.18)"
  },
  topHighlight: {
    position: "absolute",
    top: 1,
    left: "22%",
    right: "22%",
    height: 1,
    backgroundColor: "rgba(255,255,255,0.22)"
  },
  badge: {
    position: "absolute",
    color: "#FFFFFF",
    fontSize: 9,
    fontWeight: "900"
  }
});
