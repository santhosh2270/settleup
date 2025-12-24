import { cn } from "@/lib/utils";

const COLORS = [
  "bg-emerald-500",
  "bg-blue-500",
  "bg-purple-500",
  "bg-pink-500",
  "bg-yellow-500",
  "bg-red-500",
  "bg-indigo-500",
  "bg-teal-500",
];

interface AvatarInitialsProps {
  name: string;
  email?: string;
  size?: "sm" | "md" | "lg";
  className?: string;
}

export function AvatarInitials({ name, email, size = "md", className }: AvatarInitialsProps) {
  const displayName = name || email || "?";
  const initials = displayName
    .split(" ")
    .map((n) => n[0])
    .join("")
    .toUpperCase()
    .slice(0, 2);

  // Consistent color based on name
  const colorIndex = displayName.charCodeAt(0) % COLORS.length;
  const bgColor = COLORS[colorIndex];

  const sizeClasses = {
    sm: "h-8 w-8 text-xs",
    md: "h-10 w-10 text-sm",
    lg: "h-12 w-12 text-base",
  };

  return (
    <div
      className={cn(
        "flex items-center justify-center rounded-full text-white font-bold",
        bgColor,
        sizeClasses[size],
        className
      )}
    >
      {initials || "?"}
    </div>
  );
}