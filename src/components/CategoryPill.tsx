import React from "react";
import { Pressable, StyleSheet, Text } from "react-native";
import { theme } from "../theme";

type CategoryPillProps = {
  label: string;
  active?: boolean;
  onPress?: () => void;
};

export function CategoryPill({ label, active, onPress }: CategoryPillProps) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: Boolean(active) }}
      style={({ pressed }) => [
        styles.pill,
        active && styles.pillActive,
        { opacity: pressed ? 0.82 : 1 }
      ]}
    >
      <Text style={[styles.label, active && styles.labelActive]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pill: {
    minHeight: 44,
    borderRadius: theme.radiusPill,
    paddingHorizontal: 14,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: theme.surface,
    borderWidth: 1,
    borderColor: theme.border
  },
  pillActive: {
    backgroundColor: theme.primary,
    borderColor: theme.primary
  },
  label: {
    color: theme.muted,
    fontSize: 13,
    fontWeight: "700"
  },
  labelActive: {
    color: "#171209"
  }
});
