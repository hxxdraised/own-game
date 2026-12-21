import React from "react";
import { cn } from "@heroui/react";

type HostButtonColor = "green" | "red" | "gray" | "blue";

const BUTTON_COLORS: Record<HostButtonColor, string> = {
  green: "bg-green-600 hover:bg-green-500",
  red: "bg-red-600 hover:bg-red-500",
  gray: "bg-gray-600 hover:bg-gray-500",
  blue: "bg-blue-600 hover:bg-blue-500",
};

interface HostButtonProps {
  color?: HostButtonColor;
  onClick: () => void;
  disabled?: boolean;
  children: React.ReactNode;
}

export const HostButton: React.FC<HostButtonProps> = ({
  color = "blue",
  onClick,
  disabled = false,
  children,
}) => (
  <button
    onClick={onClick}
    disabled={disabled}
    className={cn(
      "flex items-center gap-3 rounded-2xl px-8 py-4 text-2xl text-white shadow-xl transition-all",
      BUTTON_COLORS[color],
      disabled && "cursor-not-allowed opacity-40 hover:bg-inherit",
    )}
  >
    {children}
  </button>
);
