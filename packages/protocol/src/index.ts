/**
 * The plugin connects to `ws://127.0.0.1:39217/?version=<its manifest Version>`. The app compares
 * that version with the plugin it bundles and offers an update when the connected one is older.
 */

export type SoundSummary = {
  id: string;
  name: string;
  /** Present when the sound has an image, and different for every image, so it can key a cache. */
  imageId?: string;
};

export type BusName = "monitor" | "broadcast";

export type BusState = {
  /** Linear gain, 0–1 (retained even while `muted` is true). */
  volume: number;
  muted: boolean;
  /** True when an output device is configured (false when set to Off). */
  enabled: boolean;
  /** Human-readable device label, or "Off". */
  label: string;
};

export type AudioState = Record<BusName, BusState>;

export type PluginToApp =
  | { type: "listSounds"; requestId: string }
  /** With a `requestId` the app answers `playResult`, saying whether the sound could be played. */
  | { type: "play"; soundId: string; requestId?: string }
  /** Sent when a Play Sound key is released; stops the sound if its mode is `hold`. */
  | { type: "release"; soundId: string }
  /** Plays a random ready sound; with a `requestId` the app answers `playResult`. */
  | { type: "playRandom"; requestId?: string }
  | { type: "stopAll" }
  | { type: "getImage"; requestId: string; soundId: string }
  | { type: "toggleMute"; bus: BusName }
  /** Shifts a bus's volume by `delta` (clamped to 0–1) and unmutes when raising it. */
  | { type: "adjustVolume"; bus: BusName; delta: number }
  | { type: "setVolume"; bus: BusName; volume: number };

export type AppToPlugin =
  | { type: "sounds"; requestId: string; sounds: SoundSummary[] }
  | { type: "soundsChanged"; sounds: SoundSummary[] }
  | { type: "playResult"; requestId: string; ok: boolean }
  /** `image` is a PNG data URL, or null when the sound has no image. */
  | { type: "image"; requestId: string; image: string | null }
  /** Ids of sounds currently playing (deduplicated). Pushed on connect and on every change. */
  | { type: "playbackChanged"; playingIds: string[] }
  /** Current state of both audio buses. Pushed on connect and on every change. */
  | { type: "audioChanged"; audio: AudioState };
