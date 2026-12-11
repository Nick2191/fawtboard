import streamDeck from "@elgato/streamdeck";
import { randomUUID } from "node:crypto";
import { EventEmitter } from "node:events";
import WebSocket from "ws";
import type {
	AppToPlugin,
	AudioState,
	BusName,
	PluginToApp,
	SoundSummary,
} from "@fawtboard/protocol";

const FAWTBOARD_PORT = 39217;
const RECONNECT_MS = 2000;
const REQUEST_TIMEOUT_MS = 2000;

type AppClientEvents = {
	soundsChanged: [SoundSummary[]];
	playbackChanged: [ReadonlySet<string>];
	audioChanged: [AudioState | null];
};

/** Connection to the fawtboard desktop app; reconnects forever while the plugin runs. */
class AppClient extends EventEmitter<AppClientEvents> {
	private socket: WebSocket | null = null;
	private readonly pending = new Map<string, (reply: AppToPlugin) => void>();
	connected = false;
	/** The app's latest sound list. Kept across a disconnect so keys hold on to their images. */
	sounds: SoundSummary[] = [];
	/** Ids of sounds currently playing in the desktop app. Cleared on disconnect. */
	playingIds = new Set<string>();
	/** Latest state of the monitor and broadcast buses, or null while disconnected. */
	audio: AudioState | null = null;

	connect(): void {
		// The app offers to update the plugin when this is older than the one it bundles.
		const version = encodeURIComponent(streamDeck.info.plugin.version);
		const socket = new WebSocket(`ws://127.0.0.1:${FAWTBOARD_PORT}/?version=${version}`);
		this.socket = socket;
		socket.on("open", () => {
			this.connected = true;
			// Changes are pushed from here on, but the list as it stands has to be asked for.
			void this.listSounds().then((sounds) => {
				if (sounds) this.setSounds(sounds);
			});
		});
		socket.on("message", (data) => {
			let msg: AppToPlugin;
			try {
				msg = JSON.parse(String(data)) as AppToPlugin;
			} catch {
				return;
			}
			switch (msg.type) {
				case "soundsChanged":
					this.setSounds(msg.sounds);
					break;
				case "playbackChanged":
					this.setPlaying(msg.playingIds);
					break;
				case "audioChanged":
					this.setAudio(msg.audio);
					break;
				default:
					this.pending.get(msg.requestId)?.(msg);
					break;
			}
		});
		// "error" is always followed by "close"; reconnect only from "close" to avoid double timers.
		socket.on("error", () => {});
		socket.on("close", () => {
			this.connected = false;
			if (this.playingIds.size > 0) this.setPlaying([]);
			if (this.audio !== null) this.setAudio(null);
			if (this.socket === socket) setTimeout(() => this.connect(), RECONNECT_MS);
		});
	}

	private setSounds(sounds: SoundSummary[]): void {
		this.sounds = sounds;
		this.emit("soundsChanged", sounds);
	}

	private setPlaying(ids: string[]): void {
		this.playingIds = new Set(ids);
		this.emit("playbackChanged", this.playingIds);
	}

	private setAudio(audio: AudioState | null): void {
		this.audio = audio;
		this.emit("audioChanged", audio);
	}

	/** Returns false when the app is not reachable. */
	send(msg: PluginToApp): boolean {
		if (!this.connected || !this.socket) return false;
		this.socket.send(JSON.stringify(msg));
		return true;
	}

	/** Sends a request and resolves with the app's reply, or null when it is unreachable or silent. */
	private ask(build: (requestId: string) => PluginToApp): Promise<AppToPlugin | null> {
		const requestId = randomUUID();
		if (!this.send(build(requestId))) return Promise.resolve(null);
		const { promise, resolve } = Promise.withResolvers<AppToPlugin | null>();
		const settle = (reply: AppToPlugin | null): void => {
			clearTimeout(timer);
			this.pending.delete(requestId);
			resolve(reply);
		};
		const timer = setTimeout(() => settle(null), REQUEST_TIMEOUT_MS);
		this.pending.set(requestId, settle);
		return promise;
	}

	/** Sound list from the app, or null when it is not running / does not answer in time. */
	async listSounds(): Promise<SoundSummary[] | null> {
		const reply = await this.ask((requestId) => ({ type: "listSounds", requestId }));
		return reply?.type === "sounds" ? reply.sounds : null;
	}

	/** Resolves false when the app is not running, or says the sound is gone or can't be played. */
	async play(soundId: string): Promise<boolean> {
		if (!this.connected) return false;
		const reply = await this.ask((requestId) => ({ type: "play", soundId, requestId }));
		// Only an explicit "no" is a failure: an older app plays the sound but never answers.
		return reply?.type === "playResult" ? reply.ok : true;
	}

	/** Notifies the app that a Play Sound key was released (stops the sound in `hold` mode). */
	release(soundId: string): boolean {
		return this.send({ type: "release", soundId });
	}

	/** Plays a random ready sound. Resolves false when disconnected or no sounds are ready. */
	async playRandom(): Promise<boolean> {
		if (!this.connected) return false;
		const reply = await this.ask((requestId) => ({ type: "playRandom", requestId }));
		return reply?.type === "playResult" ? reply.ok : false;
	}

	/** A sound's image as a data URL, or null when it has none or the app does not answer. */
	async image(soundId: string): Promise<string | null> {
		const reply = await this.ask((requestId) => ({ type: "getImage", soundId, requestId }));
		return reply?.type === "image" ? reply.image : null;
	}

	toggleMute(bus: BusName): boolean {
		return this.send({ type: "toggleMute", bus });
	}

	adjustVolume(bus: BusName, delta: number): boolean {
		return this.send({ type: "adjustVolume", bus, delta });
	}

	setVolume(bus: BusName, volume: number): boolean {
		return this.send({ type: "setVolume", bus, volume });
	}
}

export const appClient = new AppClient();
