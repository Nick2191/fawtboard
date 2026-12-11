import type { BusName } from "@fawtboard/protocol";

const BG = "#131026";
const INK = "#090714";
const VOLT = "#CCFF00";
const CORAL = "#FF4769";
const CYAN = "#38F2FF";
const MUTED_FG = "#7E7A9A";

export type VolumeKeyMode = "up" | "down" | "set";

function svgDataUrl(svg: string): string {
	return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

export function busAccent(bus: BusName): string {
	return bus === "monitor" ? CYAN : CORAL;
}

export function busShortName(bus: BusName): string {
	return bus === "monitor" ? "YOU HEAR" : "OTHERS";
}

export function busTitle(bus: BusName): string {
	return bus === "monitor" ? "You hear" : "Others hear";
}

/**
 * Wraps a custom sound PNG data URL with a crisp neon playing border and equalizer badge.
 * Uses only basic SVG primitives so Qt's Stream Deck renderer draws it cleanly.
 */
export function playingImageOverlay(pngDataUrl: string): string {
	return svgDataUrl(
		`<svg xmlns="http://www.w3.org/2000/svg" width="144" height="144" viewBox="0 0 144 144">` +
			`<image href="${pngDataUrl}" x="0" y="0" width="144" height="144" preserveAspectRatio="xMidYMid slice"/>` +
			`<rect x="5" y="5" width="134" height="134" rx="16" fill="none" stroke="${INK}" stroke-width="10"/>` +
			`<rect x="5" y="5" width="134" height="134" rx="16" fill="none" stroke="${VOLT}" stroke-width="6"/>` +
			`<rect x="92" y="14" width="38" height="28" rx="8" fill="${CORAL}" stroke="${INK}" stroke-width="4"/>` +
			`<rect x="101" y="25" width="4" height="10" rx="2" fill="${BG}"/>` +
			`<rect x="109" y="19" width="4" height="16" rx="2" fill="${BG}"/>` +
			`<rect x="117" y="23" width="4" height="12" rx="2" fill="${BG}"/>` +
			`</svg>`,
	);
}

/** Lit-up Stop All key art with an active playing-count badge in the top-right corner. */
export function stopAllActiveImage(count: number): string {
	const label = count > 9 ? "9+" : String(count);
	return svgDataUrl(
		`<svg xmlns="http://www.w3.org/2000/svg" width="144" height="144" viewBox="0 0 144 144">` +
			`<rect width="144" height="144" fill="${BG}"/>` +
			`<rect x="5" y="5" width="134" height="134" rx="16" fill="none" stroke="${CORAL}" stroke-width="5"/>` +
			`<g transform="translate(0 -8)">` +
			`<rect x="45" y="45" width="63" height="63" rx="15" fill="${CYAN}"/>` +
			`<rect x="36" y="36" width="63" height="63" rx="15" fill="${CORAL}" stroke="${INK}" stroke-width="6"/>` +
			`<rect x="54" y="54" width="27" height="27" rx="6" fill="${BG}"/>` +
			`</g>` +
			`<rect x="92" y="14" width="38" height="30" rx="10" fill="${VOLT}" stroke="${INK}" stroke-width="4"/>` +
			`<text x="111" y="35" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-weight="900" font-size="18" fill="${BG}">${label}</text>` +
			`</svg>`,
	);
}

/** Icon glyph for a bus: headphones for monitor, radio waves for broadcast. */
function busGlyph(bus: BusName, stroke: string, yOffset: number): string {
	if (bus === "monitor") {
		return (
			`<g transform="translate(0 ${yOffset})" fill="none" stroke="${stroke}" stroke-width="6.5" stroke-linecap="round" stroke-linejoin="round">` +
			`<path d="M40 76V64a32 32 0 0 1 64 0v12"/>` +
			`<rect x="36" y="72" width="16" height="26" rx="7" fill="${stroke}" stroke="${INK}" stroke-width="4"/>` +
			`<rect x="92" y="72" width="16" height="26" rx="7" fill="${stroke}" stroke="${INK}" stroke-width="4"/>` +
			`</g>`
		);
	}
	return (
		`<g transform="translate(0 ${yOffset})" fill="none" stroke="${stroke}" stroke-width="6" stroke-linecap="round" stroke-linejoin="round">` +
		`<path d="M44 48a34 34 0 0 0 0 38"/>` +
		`<path d="M100 48a34 34 0 0 1 0 38"/>` +
		`<path d="M55 57a20 20 0 0 0 0 20"/>` +
		`<path d="M89 57a20 20 0 0 1 0 20"/>` +
		`<circle cx="72" cy="67" r="7" fill="${stroke}" stroke="none"/>` +
		`<path d="M72 74v24M58 98h28"/>` +
		`</g>`
	);
}

/** Dynamic key art for Mute Output, colored by bus and live mute/connection state. */
export function muteKeyImage(
	bus: BusName,
	muted: boolean,
	enabled: boolean,
	connected: boolean,
): string {
	const accent = busAccent(bus);
	const inactive = !connected || !enabled;
	const fg = inactive ? MUTED_FG : muted ? MUTED_FG : accent;
	const border = inactive ? "#2E2A4A" : muted ? CORAL : accent;
	const status = !connected ? "OFFLINE" : !enabled ? "OFF" : muted ? "MUTED" : "LIVE";
	const pillBg = inactive ? "#262242" : muted ? CORAL : accent;
	const pillText = inactive ? MUTED_FG : BG;

	const slash =
		!inactive && muted
			? `<line x1="36" y1="92" x2="108" y2="30" stroke="${INK}" stroke-width="14" stroke-linecap="round"/>` +
				`<line x1="36" y1="92" x2="108" y2="30" stroke="${CORAL}" stroke-width="7" stroke-linecap="round"/>`
			: "";

	return svgDataUrl(
		`<svg xmlns="http://www.w3.org/2000/svg" width="144" height="144" viewBox="0 0 144 144">` +
			`<rect width="144" height="144" fill="${BG}"/>` +
			`<rect x="5" y="5" width="134" height="134" rx="16" fill="none" stroke="${border}" stroke-width="4.5"/>` +
			`<text x="72" y="29" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-weight="800" font-size="14" letter-spacing="1" fill="${fg}">${busShortName(bus)}</text>` +
			busGlyph(bus, fg, -4) +
			slash +
			`<rect x="30" y="102" width="84" height="24" rx="8" fill="${pillBg}"/>` +
			`<text x="72" y="119" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-weight="900" font-size="14" letter-spacing="0.8" fill="${pillText}">${status}</text>` +
			`</svg>`,
	);
}

/** Dynamic key art for Keypad Output Volume (Up / Down / Set). */
export function volumeKeyImage(
	bus: BusName,
	mode: VolumeKeyMode,
	volume: number | null,
	muted: boolean,
	enabled: boolean,
	targetPercent: number,
): string {
	const accent = busAccent(bus);
	const connected = volume !== null;
	const active = connected && enabled;
	const percent = connected ? Math.round(volume * 100) : 0;
	const fillWidth = active && !muted ? Math.round((percent / 100) * 104) : 0;
	const actionGlyph = mode === "up" ? "+" : mode === "down" ? "−" : `${targetPercent}%`;
	const valueLabel = !connected ? "--" : !enabled ? "OFF" : muted ? "MUTED" : `${percent}%`;
	const fg = !active || muted ? MUTED_FG : accent;
	const border = !active ? "#2E2A4A" : muted ? CORAL : accent;

	return svgDataUrl(
		`<svg xmlns="http://www.w3.org/2000/svg" width="144" height="144" viewBox="0 0 144 144">` +
			`<rect width="144" height="144" fill="${BG}"/>` +
			`<rect x="5" y="5" width="134" height="134" rx="16" fill="none" stroke="${border}" stroke-width="4"/>` +
			`<text x="72" y="29" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-weight="800" font-size="14" letter-spacing="1" fill="${fg}">${busShortName(bus)}</text>` +
			`<text x="72" y="72" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-weight="900" font-size="${mode === "set" ? 28 : 42}" fill="${active ? "#FFFFFF" : MUTED_FG}">${actionGlyph}</text>` +
			`<text x="72" y="102" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-weight="800" font-size="18" fill="${muted && active ? CORAL : fg}">${valueLabel}</text>` +
			`<rect x="20" y="114" width="104" height="10" rx="5" fill="#262242"/>` +
			(fillWidth > 0
				? `<rect x="20" y="114" width="${fillWidth}" height="10" rx="5" fill="${accent}"/>`
				: "") +
			`</svg>`,
	);
}
