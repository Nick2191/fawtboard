import {
	action,
	type Action,
	type DidReceiveSettingsEvent,
	type KeyDownEvent,
	SingletonAction,
	type WillAppearEvent,
	type WillDisappearEvent,
} from "@elgato/streamdeck";
import type { BusName } from "@fawtboard/protocol";
import { appClient } from "../app-client";
import { muteKeyImage } from "../lib/key-art";

type MuteOutputSettings = { bus?: BusName };

function resolveBus(settings?: MuteOutputSettings): BusName {
	return settings?.bus === "monitor" ? "monitor" : "broadcast";
}

@action({ UUID: "com.nick2191.fawtboard.mute" })
export class MuteOutput extends SingletonAction<MuteOutputSettings> {
	private readonly buses = new Map<string, BusName>();

	constructor() {
		super();
		appClient.on("audioChanged", () => {
			for (const key of this.actions) void this.renderKey(key);
		});
	}

	override onWillAppear(ev: WillAppearEvent<MuteOutputSettings>): Promise<void> {
		this.buses.set(ev.action.id, resolveBus(ev.payload.settings));
		return this.renderKey(ev.action);
	}

	override onWillDisappear(ev: WillDisappearEvent<MuteOutputSettings>): void {
		this.buses.delete(ev.action.id);
	}

	override onDidReceiveSettings(ev: DidReceiveSettingsEvent<MuteOutputSettings>): Promise<void> {
		this.buses.set(ev.action.id, resolveBus(ev.payload.settings));
		return this.renderKey(ev.action);
	}

	override async onKeyDown(ev: KeyDownEvent<MuteOutputSettings>): Promise<void> {
		const bus = resolveBus(ev.payload.settings);
		if (!appClient.toggleMute(bus)) await ev.action.showAlert();
	}

	private async renderKey(key: Action<MuteOutputSettings>): Promise<void> {
		if (!key.isKey()) return;
		const bus = this.buses.get(key.id) ?? "broadcast";
		const busState = appClient.audio?.[bus];
		const connected = busState !== undefined;
		const enabled = busState?.enabled ?? false;
		const muted = busState ? busState.muted || busState.volume === 0 : false;
		await key.setState(muted ? 1 : 0);
		await key.setImage(muteKeyImage(bus, muted, enabled, connected));
	}
}
