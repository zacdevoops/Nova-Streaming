import { Ionicons } from "@expo/vector-icons";
import React from "react";
import { Pressable, StyleProp, StyleSheet, Text, View, ViewStyle } from "react-native";
import { AdSlotType } from "./config";
import { theme } from "../theme";

type AdSlotProps = {
  type: AdSlotType;
  style?: StyleProp<ViewStyle>;
  onPress?: () => void;
};

export function AdSlot({ type, style, onPress }: AdSlotProps) {
  if (type === "rewarded") {
    return (
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel="Regarder une pub pour un thème ou 24 heures sans pub"
        accessibilityHint="Les récompenses publicitaires seront disponibles ultérieurement"
        style={({ pressed }) => [styles.rewarded, style, pressed && styles.pressed]}
      >
        <View style={styles.rewardedIcon}>
          <Ionicons name="gift-outline" size={20} color={theme.primary2} />
        </View>
        <View style={styles.copy}>
          <Text style={styles.rewardedTitle}>Regarder une pub pour un thème ou 24 h sans pub</Text>
          <Text style={styles.rewardedSubtitle}>Bientôt disponible</Text>
        </View>
        <Ionicons name="chevron-forward" size={17} color={theme.textMuted} />
      </Pressable>
    );
  }

  if (type === "native") {
    return (
      <View style={[styles.native, style]} accessibilityLabel="Annonce, emplacement publicitaire réservé">
        <View style={styles.nativeIcon}>
          <Ionicons name="megaphone-outline" size={18} color={theme.primary2} />
        </View>
        <View style={styles.copy}>
          <Text style={styles.nativeLabel}>Annonce</Text>
          <Text style={styles.nativeSubtitle}>Espace publicitaire réservé</Text>
        </View>
        <Text style={styles.placeholder}>À venir</Text>
      </View>
    );
  }

  return (
    <View style={[styles.banner, style]} accessibilityLabel="Emplacement de bannière publicitaire réservé">
      <Ionicons name="megaphone-outline" size={15} color={theme.textMuted} />
      <Text style={styles.bannerText}>Emplacement publicitaire</Text>
      <Text style={styles.bannerTag}>Bientôt</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    height: 48,
    borderRadius: 14,
    paddingHorizontal: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: "rgba(255,255,255,0.035)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.08)"
  },
  bannerText: {
    color: theme.textMuted,
    fontSize: 12,
    fontWeight: "600"
  },
  bannerTag: {
    color: theme.textMuted,
    fontSize: 10,
    opacity: 0.75
  },
  native: {
    minHeight: 76,
    borderRadius: theme.radiusCard,
    padding: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: theme.card,
    borderWidth: 1,
    borderColor: theme.border
  },
  nativeIcon: {
    width: 42,
    height: 42,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(214,162,74,0.1)"
  },
  copy: {
    flex: 1,
    minWidth: 0
  },
  nativeLabel: {
    color: theme.primary2,
    fontSize: 11,
    fontWeight: "800",
    letterSpacing: 0.4,
    textTransform: "uppercase"
  },
  nativeSubtitle: {
    color: theme.muted,
    fontSize: 12,
    marginTop: 4
  },
  placeholder: {
    color: theme.textMuted,
    fontSize: 10
  },
  rewarded: {
    minHeight: 66,
    marginTop: 20,
    padding: 12,
    borderRadius: 16,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: "rgba(214,162,74,0.08)",
    borderWidth: 1,
    borderColor: "rgba(214,162,74,0.2)"
  },
  rewardedIcon: {
    width: 42,
    height: 42,
    borderRadius: 13,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(214,162,74,0.12)"
  },
  rewardedTitle: {
    color: theme.text,
    fontSize: 13,
    fontWeight: "700",
    lineHeight: 18
  },
  rewardedSubtitle: {
    color: theme.muted,
    fontSize: 11,
    marginTop: 3
  },
  pressed: {
    opacity: 0.78
  }
});
