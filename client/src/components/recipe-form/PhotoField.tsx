import { ImagePlus, RefreshCw, Trash2 } from "lucide-react";
import { useId, useState } from "react";
import Spinner from "../Spinner";
import type { PhotoState } from "./formModel";

interface PhotoFieldProps {
  photo: PhotoState;
  onPick: (file: File) => void;
  onRemove: () => void;
  label: string;
  variant?: "hero" | "step";
}

function previewSrc(photo: PhotoState): string {
  switch (photo.status) {
    case "existing":
      return photo.view.thumbUrl || photo.view.url;
    case "uploading":
      return photo.localUrl;
    case "ready":
      return photo.previewUrl;
    case "empty":
      return "";
  }
}

/** Pick (or drop) a photo. It uploads straight away, so saving the recipe is instant. */
export default function PhotoField({
  photo,
  onPick,
  onRemove,
  label,
  variant = "hero",
}: PhotoFieldProps) {
  const inputId = useId();
  const [dragging, setDragging] = useState(false);
  const src = previewSrc(photo);
  const uploading = photo.status === "uploading";
  const hero = variant === "hero";

  const input = (
    <input
      id={inputId}
      type="file"
      accept="image/*"
      className="sr-only"
      onChange={(e) => {
        const file = e.target.files?.[0];
        if (file) onPick(file);
        e.target.value = "";
      }}
    />
  );

  if (!src) {
    return (
      <label
        htmlFor={inputId}
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          const file = e.dataTransfer.files?.[0];
          if (file) onPick(file);
        }}
        className={`flex cursor-pointer items-center justify-center gap-3 rounded-2xl border-2 border-dashed text-muted transition-colors hover:border-accent hover:text-fg focus-within:border-accent ${
          dragging ? "border-accent bg-accent/8" : "border-line"
        } ${hero ? "aspect-[16/9] flex-col" : "min-h-12 px-4"}`}
      >
        {input}
        <ImagePlus className={hero ? "size-8" : "size-5"} aria-hidden />
        <span className="font-semibold">{label}</span>
      </label>
    );
  }

  return (
    <div className={hero ? "" : "flex items-center gap-3"}>
      <div
        className={`relative overflow-hidden rounded-2xl bg-card ${hero ? "aspect-[16/9]" : "aspect-[4/3] w-28 shrink-0"}`}
      >
        <img src={src} alt="" decoding="async" className="size-full object-cover" />
        {uploading && (
          <div
            className="absolute inset-0 grid place-items-center bg-black/45 text-white"
            role="status"
          >
            <span className="flex items-center gap-2 text-sm font-semibold">
              <Spinner /> Uploading…
            </span>
          </div>
        )}
      </div>
      <div className={`flex gap-2 ${hero ? "mt-2" : "flex-col"}`}>
        <label
          htmlFor={inputId}
          aria-disabled={uploading}
          className={`inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-xl px-3 text-sm font-semibold hover:bg-fg/8 ${
            uploading ? "pointer-events-none opacity-50" : ""
          }`}
        >
          {input}
          <RefreshCw className="size-4" aria-hidden /> Replace
        </label>
        <button
          type="button"
          onClick={onRemove}
          className="inline-flex min-h-11 items-center gap-2 rounded-xl px-3 text-sm font-semibold text-danger hover:bg-fg/8"
        >
          <Trash2 className="size-4" aria-hidden /> Remove
        </button>
      </div>
    </div>
  );
}
