import streamDeck from "@elgato/streamdeck";

import { appClient } from "./app-client";
import { MuteOutput } from "./actions/mute-output";
import { OutputVolume } from "./actions/output-volume";
import { PlayRandom } from "./actions/play-random";
import { PlaySound } from "./actions/play-sound";
import { StopAll } from "./actions/stop-all";

streamDeck.logger.setLevel("info");

streamDeck.actions.registerAction(new PlaySound());
streamDeck.actions.registerAction(new PlayRandom());
streamDeck.actions.registerAction(new StopAll());
streamDeck.actions.registerAction(new MuteOutput());
streamDeck.actions.registerAction(new OutputVolume());

appClient.connect();
streamDeck.connect();
