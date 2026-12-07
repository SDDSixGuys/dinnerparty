import { useState } from "react";

interface AvatarProps {
  name: string;
  url?: string;
  className?: string;
}

export default function Avatar({ name, url, className = "size-8" }: AvatarProps) {
  const [failed, setFailed] = useState(false);
  const initial = name.trim().charAt(0).toUpperCase() || "?";
  if (url && !failed) {
    return (
      <img
        src={url}
        alt=""
        referrerPolicy="no-referrer"
        className={`${className} shrink-0 rounded-full object-cover`}
        onError={() => setFailed(true)}
      />
    );
  }
  return (
    <span
      aria-hidden
      className={`${className} inline-grid shrink-0 place-items-center rounded-full bg-accent/20 font-display font-semibold text-fg`}
    >
      {initial}
    </span>
  );
}
