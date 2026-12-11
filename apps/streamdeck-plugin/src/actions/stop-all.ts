import {
	action,
	type Action,
	type KeyDownEvent,
	SingletonAction,
	type WillAppearEvent,
} from "@elgato/streamdeck";
import type { JsonObject } from "@elgato/utils";
import { appClient } from "../app-client";
import { stopAllActiveImage } from "../lib/key-art";

@action({ UUID: "com.nick2191.fawtboard.stop-all" })
export class StopAll extends SingletonAction {
	constructor() {
		super();
		appClient.on("playbackChanged", () => {
			for (const key of this.actions) void this.renderKey(key);
		});
	}

	override onWillAppear(ev: WillAppearEvent<JsonObject>): Promise<void> {
		return this.renderKey(ev.action);
	}

	override async onKeyDown(ev: KeyDownEvent): Promise<void> {
		if (!appClient.send({ type: "stopAll" })) await ev.action.showAlert();
	}

	private async renderKey(key: Action<JsonObject>): Promise<void> {
		if (!key.isKey()) return;
		const count = appClient.playingIds.size;
		if (count > 0) {
			await key.setState(1);
			await key.setImage(stopAllActiveImage(count));
		} else {
			await key.setState(0);
			await key.setImage();
		}
	}
}
