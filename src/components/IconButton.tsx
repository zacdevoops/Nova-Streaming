import { Ionicons } from "@expo/vector-icons";
import React from "react";
import { GlassIconButton } from "./GlassIconButton";

type IconButtonProps = {
  icon: keyof typeof Ionicons.glyphMap;
  onPress?: () => void;
  size?: number;
};

export function IconButton({ icon, onPress, size = 44 }: IconButtonProps) {
  return <GlassIconButton icon={icon} onPress={onPress} size={size} />;
}
