import { action, type KeyDownEvent, SingletonAction } from "@elgato/streamdeck";
import { appClient } from "../app-client";

@action({ UUID: "com.nick2191.fawtboard.play-random" })
export class PlayRandom extends SingletonAction {
	override async onKeyDown(ev: KeyDownEvent): Promise<void> {
		if (!(await appClient.playRandom())) await ev.action.showAlert();
	}
}
