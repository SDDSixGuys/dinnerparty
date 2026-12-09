/** Opaque stored-image reference. Echo it back unchanged to keep an existing image. */
export type ImageRef = { key: string; thumbKey?: string } | { externalUrl: string };

export interface ImageView {
  url: string;
  thumbUrl: string;
  ref: ImageRef;
}

/** What the API accepts when saving an image field. `null` removes the image. */
export type ImageInput = { uploadKey: string; thumbUploadKey?: string } | ImageRef | null;

export type FontSize = "smallest" | "small" | "default" | "large" | "largest";

export type AlarmSound = "chime" | "beep" | "bell" | "digital";

export interface UserPreferences {
  theme: string;
  fontSize: FontSize;
  measurementSystem: "metric" | "imperial";
  defaultServings: number;
  alarmSound: AlarmSound;
  /** 0–100 */
  alarmVolume: number;
}

export interface User {
  id: string;
  email: string;
  displayName: string;
  avatarUrl: string;
  rootFolderId: string;
  preferences: UserPreferences;
}
