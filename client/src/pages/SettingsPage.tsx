import { useEffect, useRef, useState } from "react";
import { ChevronRight, Minus, Plus, Share, Volume1, Volume2, VolumeX } from "lucide-react";
import { Link } from "react-router-dom";
import toast from "react-hot-toast";
import type { AlarmSound, FontSize } from "../api/types";
import { useAuth } from "../auth/AuthContext";
import { useDebouncedCallback } from "../hooks/useDebouncedCallback";
import { alarmPlayer } from "../lib/alarm/AlarmPlayer";
import { ALARM_SOUNDS } from "../lib/alarm/sounds";
import { presets, useTheme } from "../ThemeContext";
import PageHeader from "../components/PageHeader";
import ThemeSwatch from "../components/ThemeSwatch";
import { errorMessage } from "../lib/errors";

const FONT_SIZES: { value: FontSize; label: string; px: number }[] = [
  { value: "smallest", label: "Smallest", px: 13 },
  { value: "small", label: "Small", px: 15 },
  { value: "default", label: "Default", px: 17 },
  { value: "large", label: "Large", px: 20 },
  { value: "largest", label: "Largest", px: 23 },
];

// JS enumerates numeric keys ("8008") first; keep the original preset order instead.
const THEME_ORDER = Object.entries(presets).sort(
  ([a], [b]) => Number(/^\d+$/.test(a)) - Number(/^\d+$/.test(b))
);

export default function SettingsPage() {
  const { themeName, setTheme, fontSize, setFontSize } = useTheme();
  const { user, updatePreferences } = useAuth();
  const servings = user?.preferences.defaultServings ?? 4;

  const setServings = (value: number) => {
    updatePreferences({ defaultServings: value }).catch((err: unknown) =>
      toast.error(errorMessage(err, "Couldn't save that setting"))
    );
  };

  const alarmSound = user?.preferences.alarmSound ?? "chime";
  const savedVolume = user?.preferences.alarmVolume ?? 80;
  // Slider value while dragging; saved once the user stops moving it.
  const [draftVolume, setDraftVolume] = useState<number | null>(null);
  const alarmVolume = draftVolume ?? savedVolume;
  const previewing = useRef(false);

  const preview = (sound: AlarmSound, volume: number) => {
    previewing.current = true;
    void alarmPlayer.start(sound, volume, { loop: false });
  };
  useEffect(
    () => () => {
      if (previewing.current) alarmPlayer.stop();
    },
    []
  );

  const setAlarmSound = (sound: AlarmSound) => {
    preview(sound, alarmVolume);
    updatePreferences({ alarmSound: sound }).catch((err: unknown) =>
      toast.error(errorMessage(err, "Couldn't save that setting"))
    );
  };

  const saveVolume = useDebouncedCallback((value: number) => {
    updatePreferences({ alarmVolume: value })
      .catch((err: unknown) => toast.error(errorMessage(err, "Couldn't save that setting")))
      .finally(() => setDraftVolume(null));
  }, 400);

  const changeVolume = (value: number) => {
    setDraftVolume(value);
    alarmPlayer.setVolume(value);
    saveVolume(value);
  };

  const VolumeIcon = alarmVolume === 0 ? VolumeX : alarmVolume < 50 ? Volume1 : Volume2;

  return (
    <>
      <PageHeader title="Settings" />
      <div className="mx-auto max-w-4xl px-safe md:px-8">
        <p className="text-muted">
          Saved to your account, so every device you sign in on looks the same.
        </p>

        <section className="mt-8" aria-labelledby="text-size-heading">
          <h2 id="text-size-heading" className="text-2xl font-semibold">
            Text size
          </h2>
          <p className="mt-1 text-muted">Bigger text is easier to read from across the counter.</p>
          <div
            role="radiogroup"
            aria-labelledby="text-size-heading"
            className="mt-4 grid grid-cols-5 gap-1 rounded-2xl border border-line bg-card p-1"
          >
            {FONT_SIZES.map((f) => {
              const active = fontSize === f.value;
              return (
                <button
                  key={f.value}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  aria-label={f.label}
                  onClick={() => setFontSize(f.value)}
                  className={`flex min-h-14 flex-col items-center justify-center rounded-xl transition-colors ${
                    active ? "bg-btn text-btn-fg" : "text-muted hover:text-fg"
                  }`}
                >
                  <span className="font-display leading-none font-bold" style={{ fontSize: f.px }}>
                    Aa
                  </span>
                  <span className="mt-1 hidden text-xs font-semibold sm:block">{f.label}</span>
                </button>
              );
            })}
          </div>
        </section>

        <section className="mt-10" aria-labelledby="theme-heading">
          <h2 id="theme-heading" className="text-2xl font-semibold">
            Theme
          </h2>
          <div
            role="radiogroup"
            aria-labelledby="theme-heading"
            className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4"
          >
            {THEME_ORDER.map(([key, preset]) => (
              <ThemeSwatch
                key={key}
                preset={preset}
                selected={themeName === key}
                onSelect={() => setTheme(key)}
              />
            ))}
          </div>
        </section>

        <section className="mt-10" aria-labelledby="cooking-heading">
          <h2 id="cooking-heading" className="text-2xl font-semibold">
            Cooking
          </h2>
          <div className="mt-4 flex items-center justify-between gap-4 rounded-2xl border border-line bg-card p-4">
            <div>
              <p className="font-semibold">Default servings</p>
              <p className="text-sm text-muted">Used when you start a new recipe.</p>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                aria-label="Fewer servings"
                disabled={servings <= 1}
                onClick={() => setServings(servings - 1)}
                className="grid size-11 place-items-center rounded-full border border-line disabled:opacity-40"
              >
                <Minus className="size-4.5" />
              </button>
              <output className="w-10 text-center font-display text-xl font-bold tabular-nums">
                {servings}
              </output>
              <button
                type="button"
                aria-label="More servings"
                disabled={servings >= 100}
                onClick={() => setServings(servings + 1)}
                className="grid size-11 place-items-center rounded-full border border-line disabled:opacity-40"
              >
                <Plus className="size-4.5" />
              </button>
            </div>
          </div>

          <div className="mt-3 rounded-2xl border border-line bg-card p-4">
            <p id="alarm-sound-heading" className="font-semibold">
              Timer alarm
            </p>
            <p className="text-sm text-muted">
              Plays when a timer finishes. Tap a sound to hear it.
            </p>
            <div
              role="radiogroup"
              aria-labelledby="alarm-sound-heading"
              className="mt-4 grid grid-cols-2 gap-1 rounded-2xl border border-line p-1 sm:grid-cols-4"
            >
              {ALARM_SOUNDS.map((s) => {
                const active = alarmSound === s.id;
                return (
                  <button
                    key={s.id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => setAlarmSound(s.id)}
                    className={`min-h-12 rounded-xl font-semibold transition-colors ${
                      active ? "bg-btn text-btn-fg" : "text-muted hover:text-fg"
                    }`}
                  >
                    {s.label}
                  </button>
                );
              })}
            </div>
            <div className="mt-4 flex items-center gap-3">
              <button
                type="button"
                aria-label="Play alarm sound"
                onClick={() => preview(alarmSound, alarmVolume)}
                className="grid size-11 shrink-0 place-items-center rounded-full border border-line hover:border-accent"
              >
                <VolumeIcon className="size-5" />
              </button>
              <input
                type="range"
                min={0}
                max={100}
                step={5}
                value={alarmVolume}
                aria-label="Alarm volume"
                aria-valuetext={`${alarmVolume}%`}
                onChange={(e) => changeVolume(Number(e.target.value))}
                className="h-11 min-w-0 flex-1 accent-accent"
              />
              <output className="w-12 text-right font-display font-bold tabular-nums">
                {alarmVolume}%
              </output>
            </div>
          </div>
        </section>

        <section className="mt-10" aria-labelledby="importing-heading">
          <h2 id="importing-heading" className="text-2xl font-semibold">
            Importing recipes
          </h2>
          <Link
            to="/shortcut"
            className="mt-4 flex min-h-16 items-center gap-4 rounded-2xl border border-line bg-card p-4 transition-colors hover:border-accent"
          >
            <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-accent/15 text-accent">
              <Share className="size-5" aria-hidden />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block font-semibold">iPhone Shortcut</span>
              <span className="block text-sm text-muted">
                Save recipes straight from Safari, from any site.
              </span>
            </span>
            <ChevronRight className="size-5 shrink-0 text-muted" aria-hidden />
          </Link>
        </section>
      </div>
    </>
  );
}
