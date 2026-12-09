export type ThemeName = string;
export type FontSize = "smallest" | "small" | "default" | "large" | "largest";
export type MeasurementSystem = "metric" | "imperial";
export const ALARM_SOUNDS = ["chime", "beep", "bell", "digital"] as const;
export type AlarmSound = (typeof ALARM_SOUNDS)[number];

export interface UserPreferences {
  theme: ThemeName;
  fontSize: FontSize;
  measurementSystem: MeasurementSystem;
  defaultServings: number;
  alarmSound: AlarmSound;
  /** 0–100 */
  alarmVolume: number;
}

export const DEFAULT_PREFERENCES: UserPreferences = {
  theme: "default",
  fontSize: "default",
  measurementSystem: "imperial",
  defaultServings: 4,
  alarmSound: "chime",
  alarmVolume: 80,
};

export interface User {
  id: string;
  email: string;
  emailVerified: boolean;
  displayName: string;
  avatarUrl: string;
  rootFolderId: string;
  preferences: UserPreferences;
  /** External identities linked to this account (mirrors the IDENTITY# index items). */
  identities: Array<{ provider: string; subject: string }>;
  /** Incremented to invalidate every outstanding session for this user ("log out everywhere"). */
  sessionVersion: number;
  createdAt: string;
  updatedAt: string;
}

/** Link between an external identity (e.g. a Google account) and a local user. */
export interface Identity {
  provider: string;
  subject: string;
  userId: string;
  createdAt: string;
}

export interface PublicUser {
  id: string;
  email: string;
  displayName: string;
  avatarUrl: string;
  rootFolderId: string;
  preferences: UserPreferences;
}

export function toPublicUser(user: User): PublicUser {
  return {
    id: user.id,
    email: user.email,
    displayName: user.displayName,
    avatarUrl: user.avatarUrl,
    rootFolderId: user.rootFolderId,
    preferences: { ...DEFAULT_PREFERENCES, ...user.preferences },
  };
}
