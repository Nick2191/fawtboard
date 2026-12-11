import {
	action,
	type Action,
	type DialDownEvent,
	type DialRotateEvent,
	type DidReceiveSettingsEvent,
	type KeyDownEvent,
	SingletonAction,
	type TouchTapEvent,
	type WillAppearEvent,
	type WillDisappearEvent,
} from "@elgato/streamdeck";
import type { BusName } from "@fawtboard/protocol";
import { appClient } from "../app-client";
import { busAccent, busTitle, volumeKeyImage, type VolumeKeyMode } from "../lib/key-art";

type OutputVolumeSettings = {
	bus?: BusName;
	/** Keypad only: whether pressing raises, lowers, or jumps to `target`. */
	mode?: VolumeKeyMode;
	/** Step size in percent (1–50) for dials and Keypad Up/Down. */
	step?: number;
	/** Target volume in percent (0–100) for Keypad Set mode. */
	target?: number;
};

type ResolvedSettings = {
	bus: BusName;
	mode: VolumeKeyMode;
	step: number;
	target: number;
};

function resolveSettings(settings?: OutputVolumeSettings): ResolvedSettings {
	const bus: BusName = settings?.bus === "monitor" ? "monitor" : "broadcast";
	const mode: VolumeKeyMode =
		settings?.mode === "down" || settings?.mode === "set" ? settings.mode : "up";
	const rawStep = Number(settings?.step);
	const step = Number.isFinite(rawStep) && rawStep >= 1 ? Math.min(50, Math.round(rawStep)) : 5;
	const rawTarget = Number(settings?.target);
	const target =
		Number.isFinite(rawTarget) && rawTarget >= 0 ? Math.min(100, Math.round(rawTarget)) : 100;
	return { bus, mode, step, target };
}

function dialIcon(bus: BusName, muted: boolean): string {
	return `imgs/actions/volume/dial-${bus}${muted ? "-muted" : ""}.png`;
}

@action({ UUID: "com.nick2191.fawtboard.volume" })
export class OutputVolume extends SingletonAction<OutputVolumeSettings> {
	private readonly settingsById = new Map<string, ResolvedSettings>();

	constructor() {
		super();
		appClient.on("audioChanged", () => {
			for (const item of this.actions) void this.renderAction(item);
		});
	}

	override onWillAppear(ev: WillAppearEvent<OutputVolumeSettings>): Promise<void> {
		this.settingsById.set(ev.action.id, resolveSettings(ev.payload.settings));
		return this.renderAction(ev.action);
	}

	override onWillDisappear(ev: WillDisappearEvent<OutputVolumeSettings>): void {
		this.settingsById.delete(ev.action.id);
	}

	override onDidReceiveSettings(ev: DidReceiveSettingsEvent<OutputVolumeSettings>): Promise<void> {
		this.settingsById.set(ev.action.id, resolveSettings(ev.payload.settings));
		return this.renderAction(ev.action);
	}

	override async onDialRotate(ev: DialRotateEvent<OutputVolumeSettings>): Promise<void> {
		const { bus, step } = resolveSettings(ev.payload.settings);
		const delta = (ev.payload.ticks * step) / 100;
		if (!appClient.adjustVolume(bus, delta)) await ev.action.showAlert();
	}

	override async onDialDown(ev: DialDownEvent<OutputVolumeSettings>): Promise<void> {
		const { bus } = resolveSettings(ev.payload.settings);
		if (!appClient.toggleMute(bus)) await ev.action.showAlert();
	}

	override async onTouchTap(ev: TouchTapEvent<OutputVolumeSettings>): Promise<void> {
		const { bus } = resolveSettings(ev.payload.settings);
		if (!appClient.toggleMute(bus)) await ev.action.showAlert();
	}

	override async onKeyDown(ev: KeyDownEvent<OutputVolumeSettings>): Promise<void> {
		const { bus, mode, step, target } = resolveSettings(ev.payload.settings);
		const ok =
			mode === "up"
				? appClient.adjustVolume(bus, step / 100)
				: mode === "down"
					? appClient.adjustVolume(bus, -step / 100)
					: appClient.setVolume(bus, target / 100);
		if (!ok) await ev.action.showAlert();
	}

	private async renderAction(item: Action<OutputVolumeSettings>): Promise<void> {
		const { bus, mode, target } = this.settingsById.get(item.id) ?? resolveSettings();
		const busState = appClient.audio?.[bus];
		const connected = busState !== undefined;
		const enabled = busState?.enabled ?? false;
		const muted = busState ? busState.muted || busState.volume === 0 : false;
		const percent = busState ? Math.round(busState.volume * 100) : 0;

		if (item.isDial()) {
			const value = !connected ? "--" : !enabled ? "OFF" : muted ? "MUTED" : `${percent}%`;
			await item.setFeedback({
				title: busTitle(bus),
				icon: dialIcon(bus, !connected || !enabled || muted),
				value,
				indicator: {
					value: connected && enabled && !muted ? percent : 0,
					bar_fill_c: busAccent(bus),
					bar_bg_c: "#262242",
					enabled: connected && enabled,
				},
			});
			return;
		}

		if (item.isKey()) {
			await item.setImage(
				volumeKeyImage(bus, mode, busState ? busState.volume : null, muted, enabled, target),
			);
		}
	}
}
