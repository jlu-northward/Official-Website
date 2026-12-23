import { useId, useMemo } from "react";
import { portraitFor } from "./data-2026";

const mirror = (half: string) =>
	`${half}<g transform="translate(300 0) scale(-1 1)">${half}</g>`;

const spark = (x: number, y: number, scale: number) =>
	`<path class="badge-star" transform="translate(${x} ${y}) scale(${scale})" d="M0-13Q1-1 10 0Q1 1 0 13Q-1 1-10 0Q-1-1 0-13Z" fill="#f3ead4"/>`;

const animals: Record<string, (id: string) => string> = {
	SCHOLAR: (id: string) => `
		<g class="animal-owl" transform="translate(150 150) scale(0.91) translate(-150 -150)">
			<path d="M150 72Q113 73 79 52Q76 73 87 91C52 117 67 164 86 177Q62 192 61 227L150 228L239 227Q238 192 214 177C233 164 248 117 213 91Q224 73 221 52Q187 73 150 72Z" fill="url(#${id}-lake)" stroke="#0e263e" stroke-width="2.2"/>
			${mirror(`
				<path d="M151 103C126 82 90 84 78 113C63 151 100 175 151 190" fill="url(#${id}-frost)" stroke="#0e263e" stroke-width="2.2"/>
				<path d="M151 113Q125 97 88 103C80 144 106 162 151 175" fill="url(#${id}-ice)"/>
				<circle cx="114" cy="131" r="25" fill="#0e263e" stroke="#0e263e" stroke-width="2.2"/>
				<circle cx="114" cy="131" r="19" fill="#d4edff"/>
				<circle cx="115" cy="130" r="13" fill="#0e263e"/>
				<circle cx="111.36" cy="125.84" r="4.16" fill="url(#${id}-ice)"/>
				<path d="M82 61Q91 87 119 89M71 141Q72 157 93 164" fill="none" stroke="#d4edff" stroke-width="2.4"/>
			`)}
			<path d="M91 96Q130 91 150 112Q170 91 209 96Q164 110 150 138Q136 110 91 96Z" fill="url(#${id}-lake)" stroke="#0e263e" stroke-width="2.5"/>
			<path d="M139 151L150 140L161 151L150 170Z" fill="url(#${id}-amber)" stroke="#0e263e" stroke-width="2.2"/>
			${spark(150, 90, 0.8)}
			${mirror(`
				<path d="M150 199Q116 176 50 177L61 229Q112 227 150 249Z" fill="url(#${id}-lake)" stroke="#0e263e" stroke-width="4"/>
				<path d="M150 194Q134 174 61 165L68 221Q123 221 150 241Z" fill="url(#${id}-ice)" stroke="#0e263e" stroke-width="2.2"/>
				<path d="M77 179Q117 182 139 197M79 207Q113 208 139 221M80 193Q114 194 140 209M94 181L97 209M116 186L118 213" fill="none" stroke="#517890" stroke-width="2"/>
				<path d="M51 176Q34 211 81 210Q76 184 51 176Z" fill="url(#${id}-frost)" stroke="#0e263e" stroke-width="2.2"/>
				<path d="M49 190L68 204" fill="none" stroke="#517890" stroke-width="3"/>
			`)}
			<path class="badge-glint" d="M170 212L183 208L183 244L176 239L170 246Z" fill="url(#${id}-lake)" stroke="#0e263e" stroke-width="2"/>
			${spark(149, 49, 1)}
			${spark(118, 58, 0.4)}
			${spark(182, 58, 0.4)}
		</g>`,
	BRIDGE: (id: string) => `
		<g class="animal-swans" transform="translate(150 150) scale(0.89) translate(-150 -150)">
			<circle cx="150" cy="109" r="66" fill="url(#${id}-mist)"/>
			<circle cx="150" cy="109" r="72" fill="none" stroke="#d4edff" stroke-width="1"/>
			<path d="M126 129H174L170 131H129ZM135 138H165V139H135Z" fill="#c9e8ff" opacity=".45"/>
			<path d="M-30 169Q58 157 120 178T330 168V295H-30Z" fill="url(#${id}-mist)"/>
			${mirror(`
				<path d="M45 178Q69 155 94 167C69 121 73 84 111 80Q135 77 146 105L138 117C112 82 91 115 131 166Q153 198 127 217L57 216Z" fill="url(#${id}-ice)" stroke="#0e263e" stroke-width="2.2"/>
				<path d="M104 162Q77 119 95 102Q85 120 115 161Q145 197 124 211L98 209Z" fill="#9ac5d9"/>
				<path d="M127 209C127 188 101 168 41 142Q45 160 60 175L40 169Q52 199 79 208Z" fill="url(#${id}-ice)" stroke="#0e263e" stroke-width="2.2"/>
				<path d="M51 155Q81 183 108 191Q86 190 66 179Q82 198 101 200Q71 199 50 180Q70 212 120 208Q114 183 51 155Z" fill="#9ac5d9"/>
				<path d="M132 106Q139 99 145 103L150 125Q138 121 132 106Z" fill="url(#${id}-amber)" stroke="#0e263e" stroke-width="2.2"/>
				<circle cx="132" cy="103" r="5" fill="#0e263e"/>
				<circle cx="124" cy="100" r="3.8" fill="#0e263e"/>
				<circle cx="122.936" cy="98.784" r="1.216" fill="url(#${id}-ice)"/>
			`)}
			${mirror(`
				<path class="badge-glint" d="M26 203Q54 214 115 213M60 224L128 225M96 236H140M124 244H148" fill="none" stroke="#d4edff" stroke-width="2.8"/>
			`)}
			${spark(150, 149, 1)}
			${spark(150, 219, 0.6)}
			${spark(67, 110, 0.5)}
			${spark(235, 90, 0.6)}
		</g>`,
	CHRONICLER: (id: string) => `
		<g class="animal-pigeon" transform="translate(150 150) scale(0.86) translate(-145 -150)">
			<path d="M152 159Q97 153 38 116L52 142L38 141Q60 170 107 181L58 219L84 230L143 183Z" fill="url(#${id}-lake)" stroke="#0e263e" stroke-width="2.2"/>
			<path d="M134 154Q97 109 96 53Q123 60 146 94L142 66Q166 78 173 116L184 94Q193 129 177 145Z" fill="url(#${id}-frost)" stroke="#0e263e" stroke-width="2.2"/>
			<path d="M205 118L248 132L209 140Z" fill="url(#${id}-amber)" stroke="#0e263e" stroke-width="2.2"/>
			<path d="M57 213Q101 174 129 148C166 118 159 88 197 94Q225 100 220 132Q199 134 194 162Q185 203 116 206L77 235Z" fill="url(#${id}-ice)" stroke="#0e263e" stroke-width="2.2"/>
			<path d="M91 206Q151 179 158 151L202 146Q193 200 122 203Z" fill="#9ac5d9"/>
			<path d="M145 143Q137 92 44 66Q45 79 68 93L37 83Q44 103 72 114L44 108Q65 139 97 145L76 148Q112 181 145 166" fill="url(#${id}-ice)" stroke="#0e263e" stroke-width="2.2"/>
			<path d="M64 85Q104 100 123 126M64 106Q103 121 113 135M67 124Q85 137 107 144" fill="none" stroke="#517890" stroke-width="2.4"/>
			<path d="M166 111Q170 142 201 143L196 153Q163 155 158 125Z" fill="#9ac5d9" stroke="#0e263e" stroke-width="2.2"/>
			<circle cx="203" cy="114" r="5" fill="#0e263e"/>
			<circle cx="201.6" cy="112.4" r="1.6" fill="url(#${id}-ice)"/>
			<g transform="translate(148 176) rotate(-13)">
				<path d="M0 0H82V54H0Z" fill="url(#${id}-ice)" stroke="#0e263e" stroke-width="2.2"/>
				<path d="M0 53L40 18L82 53" fill="none" stroke="#517890" stroke-width="2"/>
				<path d="M0 0L42 34L82 0Z" fill="url(#${id}-ice)" stroke="#0e263e" stroke-width="2.2"/>
				<circle cx="41" cy="32" r="8" fill="url(#${id}-lake)" stroke="#0e263e" stroke-width="2"/>
				${spark(41, 32, 0.4)}
			</g>
			${spark(203, 68, 0.99)}
			${spark(236, 161, 0.5)}
			<path class="badge-glint" d="M48 174L73 183M39 184L61 191" fill="none" stroke="#d4edff" stroke-width="2"/>
		</g>`,
	VOICE: (id: string) => `
		<g class="animal-frog" transform="translate(150 150) scale(0.92) translate(-150 -150)">
			<path d="M45 218Q69 186 150 196Q221 188 258 214Q236 253 161 246L147 227L130 246Q54 244 45 218Z" fill="url(#${id}-lake)" stroke="#0e263e" stroke-width="2.2"/>
			${mirror(`
				<path d="M149 151Q85 137 67 179Q54 204 103 220H150Z" fill="url(#${id}-lake)" stroke="#0e263e" stroke-width="2.2"/>
			`)}
			<path d="M73 109C65 68 111 53 130 81Q150 77 170 81C191 49 235 74 227 111C258 150 216 185 150 183C88 185 40 158 73 109Z" fill="url(#${id}-frost)" stroke="#0e263e" stroke-width="2.2"/>
			${mirror(`
				<circle cx="104" cy="100" r="21" fill="url(#${id}-ice)" stroke="#0e263e" stroke-width="2.2"/>
				<circle cx="107" cy="99" r="12" fill="#0e263e"/>
				<circle cx="103.64" cy="95.16" r="3.84" fill="url(#${id}-ice)"/>
				<circle cx="88" cy="136" r="9" fill="#9ac5d9"/>
			`)}
			<path d="M101 131Q150 143 199 131Q196 157 150 164Q106 158 101 131Z" fill="#0e263e" stroke="#0e263e" stroke-width="2.2"/>
			<path d="M121 153Q150 135 180 153Q150 171 121 153Z" fill="#9ac5d9"/>
			<path d="M89 163Q150 183 211 163L213 207H154L137 225L138 207H89Z" fill="url(#${id}-ice)" stroke="#0e263e" stroke-width="2.2"/>
			<circle cx="129" cy="190" r="5" fill="#0e263e"/>
			<circle cx="150" cy="190" r="5" fill="#0e263e"/>
			<circle cx="171" cy="190" r="5" fill="#0e263e"/>
			${mirror(`
				<path d="M103 173Q88 157 77 177Q73 193 87 187Q90 197 98 188Q110 194 103 173Z" fill="url(#${id}-frost)" stroke="#0e263e" stroke-width="2.2"/>
				<path class="badge-glint" d="M58 107Q48 113 49 125M51 98Q38 105 37 121" fill="none" stroke="#d4edff" stroke-width="3"/>
			`)}
			${spark(150, 53, 0.99)}
			${spark(110, 225, 0.5)}
			${spark(240, 166, 0.6)}
		</g>`,
	REVIEWER: (id: string) => `
		<g class="animal-squirrel" transform="translate(150 150) scale(0.9) translate(-145 -150)">
			<path d="M145 227C31 247 22 107 83 78C136 50 149 126 115 131C102 133 95 126 101 115Q73 138 127 169Z" fill="url(#${id}-lake)" stroke="#0e263e" stroke-width="2.2"/>
			<path d="M114 222C35 192 51 84 106 88C64 92 69 151 121 184Z" fill="#9ac5d9"/>
			<path d="M94 199Q47 152 77 109M84 153Q94 169 111 175" fill="none" stroke="#d4edff" stroke-width="2"/>
			<path d="M114 224Q91 180 139 142Q120 129 139 104L132 60Q155 64 169 89L186 59Q203 74 196 96L225 127L240 134Q228 161 202 159L198 186Q212 222 182 229Z" fill="url(#${id}-frost)" stroke="#0e263e" stroke-width="2.2"/>
			<path d="M146 78L157 96L144 101Z M185 76L190 93L176 90Z" fill="#517890"/>
			<path d="M146 135Q159 117 181 131Q212 148 237 134Q226 158 201 156Q185 160 194 179L168 209Q173 175 146 135Z" fill="url(#${id}-ice)"/>
			<circle cx="195" cy="114" r="7" fill="#0e263e"/>
			<circle cx="193.04" cy="111.76" r="2.24" fill="url(#${id}-ice)"/>
			<circle cx="237" cy="134" r="5" fill="#0e263e"/>
			<path d="M99 223Q109 174 148 198L165 220Q198 219 187 235H118Z" fill="url(#${id}-frost)" stroke="#0e263e" stroke-width="2.2"/>
			<g transform="translate(212 197) scale(0.94)">
				<path d="M0-50L15-20L49-15L24 9L30 44L0 29L-31 44L-24 9L-49-15L-15-20Z" fill="url(#${id}-frost)" stroke="#0e263e" stroke-width="4"/>
				<path class="badge-glint" d="M0-44L0 0L-41-13L-13-16Z M0 0L42-13L20 8L25 37Z" fill="url(#${id}-ice)"/>
				<path d="M0 0L0 25L-26 37Z" fill="#517890"/>
				<g transform="translate(-9 -7) scale(0.7)">
				<path d="M0-13Q1-1 10 0Q1 1 0 13Q-1 1-10 0Q-1-1 0-13Z" fill="white"/>
			</g>
			</g>
			<path d="M154 177Q173 180 185 189Q194 198 180 203L151 196" fill="url(#${id}-frost)" stroke="#0e263e" stroke-width="2.2"/>
			${spark(222, 82, 0.99)}
			${spark(104, 48, 0.5)}
			<g transform="translate(71 219) rotate(-23) scale(.69)">
				<g transform="rotate(-10)">
				<path d="M0 0Q-4-18-24-23Q-18-33-4-33L-1-24L1-34Q18-36 24-23Q5-18 0 0Z" fill="#d4edff" stroke="#0e263e" stroke-width="1.8"/>
				<path d="M0 5Q-1-12-13-24M0 0Q0-12 12-25" fill="none" stroke="#517890" stroke-width="1.3"/>
			</g>
			</g>
		</g>`,
	REGULAR: (id: string) => `
		<g class="animal-cat" transform="translate(150 150) scale(0.91) translate(-150 -150)">
			<g transform="translate(209 78) scale(1.3)">
				<path d="M4-20A20 20 0 1 0 20 5A18 18 0 0 1 4-20" fill="url(#${id}-ice)"/>
			</g>
			<path class="badge-tail" d="M201 178C235 166 261 183 255 210C252 228 238 239 224 231C214 225 217 214 226 213C235 219 242 213 239 204C235 193 220 196 203 207Z" fill="url(#${id}-amber)" stroke="#0e263e" stroke-width="2.2"/>
			<path class="badge-tail-highlight" d="M229 190Q247 197 244 213Q241 225 231 225" fill="none" stroke="url(#${id}-ice)" stroke-width="3"/>
			<path d="M89 228Q35 200 59 125L49 62Q72 64 107 92Q129 85 155 94L193 62L192 127Q209 149 191 172Q211 213 180 231Z" fill="url(#${id}-amber)" stroke="#0e263e" stroke-width="2.2"/>
			<path d="M60 76L91 98L68 111Z M182 79L182 109L162 97Z" fill="#517890"/>
			<path d="M76 132Q100 154 126 125Q147 150 177 132C181 177 79 175 76 132Z" fill="url(#${id}-ice)"/>
			<path d="M87 128Q96 118 105 127M147 127Q156 117 165 126M115 144Q121 151 126 142Q131 150 138 144" fill="none" stroke="#0e263e" stroke-width="2.2"/>
			<path d="M119 135H133Q126 147 119 135Z" fill="#0e263e"/>
			<path d="M109 94L115 110L120 91H127L133 114L138 91L144 92L149 106L154 95Z M59 126L79 132L55 138Z M193 131L174 137L197 143Z" fill="#517890"/>
			<path d="M83 142L44 138M81 148L48 156M169 144L206 137M170 150L206 155" fill="none" stroke="url(#${id}-ice)" stroke-width="1.8"/>
			<path d="M70 154Q126 171 188 153L198 179Q121 202 65 178Z" fill="url(#${id}-lake)" stroke="#0e263e" stroke-width="2.2"/>
			<path d="M161 175Q197 195 180 234L208 228Q213 188 182 167Z" fill="url(#${id}-lake)" stroke="#0e263e" stroke-width="2.2"/>
			<path d="M78 157Q136 175 197 152L199 169Q120 197 67 170Z" fill="url(#${id}-frost)" stroke="#0e263e" stroke-width="2.2"/>
			<path d="M84 160L82 173M92 163L90 175M181 159L186 172M188 157L192 170M189 212L206 206M189 221L206 215" fill="none" stroke="url(#${id}-ice)" stroke-width="3"/>
			${spark(134, 173, 0.99)}
			<g class="badge-glint" transform="translate(228 122) rotate(24)">
				<circle cx="0" cy="0" r="9" fill="url(#${id}-ice)"/>
				<circle cx="-11" cy="-9" r="4" fill="url(#${id}-ice)"/>
				<circle cx="0" cy="-15" r="4" fill="url(#${id}-ice)"/>
				<circle cx="11" cy="-9" r="4" fill="url(#${id}-ice)"/>
			</g>
			${spark(124, 64, 0.7)}
			${spark(72, 199, 0.5)}
		</g>`,
};

function glass(id: string) {
	const layer = (
		name: string,
		top: string,
		bottom: string,
		opacity: number,
	) => `
		<linearGradient id="${id}-${name}" x2=".28" y2="1">
			<stop stop-color="${top}" stop-opacity="${opacity}"/>
			<stop offset="1" stop-color="${bottom}" stop-opacity="${opacity - 0.04}"/>
		</linearGradient>`;
	return `<defs>
		${layer("lake", "#8cbad3", "#386087", 0.97)}
		${layer("ice", "#f4fbff", "#aed5e8", 1)}
		${layer("frost", "#c2e6ef", "#6ca9ca", 0.99)}
		${layer("amber", "#e7d2b9", "#a68d80", 0.99)}
		${layer("mist", "#cbe9ff", "#80abc5", 0.36)}
		<linearGradient id="${id}-rim" x2=".52" y2="1">
			<stop stop-color="#f6feff"/>
			<stop offset=".32" stop-color="#92c8ef" stop-opacity=".28"/>
			<stop offset=".61" stop-color="#b6e2fc" stop-opacity=".68"/>
			<stop offset=".79" stop-color="#7cafd4" stop-opacity=".32"/>
			<stop offset="1" stop-color="#e0f6ff"/>
		</linearGradient>
		<radialGradient id="${id}-glass" cx=".49" cy=".47" r=".55">
			<stop stop-color="#84b4e0" stop-opacity=".08"/>
			<stop offset=".82" stop-color="#679cc3" stop-opacity=".21"/>
			<stop offset="1" stop-color="#c1efff" stop-opacity=".43"/>
		</radialGradient>
		<clipPath id="${id}-clip"><circle cx="150" cy="150" r="118"/></clipPath>
	</defs>`;
}

const motion = `<style>
	@media (prefers-reduced-motion: no-preference) {
		.yr-badge-live .badge-ticks { transform-origin: 150px 150px; animation: yr-dial 100s linear infinite; }
		.yr-badge-live .badge-star, .yr-badge-live .badge-glint { animation: yr-glint 3.8s ease-in-out infinite alternate; }
		.yr-badge-live .badge-star:nth-child(odd) { animation-delay: -2s; }
	}
	@keyframes yr-dial { to { transform: rotate(360deg); } }
	@keyframes yr-glint { from { opacity: .53; } to { opacity: 1; } }
</style>`;

export function portraitArtworkSvg(
	code: string,
	width: number,
	height: number,
	animated = false,
	instance = "",
) {
	const portrait = portraitFor(code);
	const id = `yr-badge-${portrait.code}-${instance.replace(/[^\w-]/g, "")}`;
	return `<svg xmlns="http://www.w3.org/2000/svg" width="${Number(width)}" height="${Number(height)}" viewBox="0 0 300 300" class="${animated ? "yr-badge-live" : "yr-badge"}" role="img" aria-label="${portrait.name}徽章" stroke-linecap="round" stroke-linejoin="round">
		${glass(id)}
		${animated ? motion : ""}
		<circle cx="150" cy="150" r="138" fill="url(#${id}-glass)" stroke="url(#${id}-rim)" stroke-width="2.5"/>
		<circle class="badge-ticks" cx="150" cy="150" r="128" fill="none" stroke="#c6e8fe" stroke-opacity=".46" stroke-width="4" stroke-dasharray="1 9.053" stroke-linecap="butt"/>
		<circle cx="150" cy="150" r="119" fill="#102640" fill-opacity=".29" stroke="url(#${id}-rim)" stroke-width="1.5"/>
		<g clip-path="url(#${id}-clip)">
			<g class="badge-stars" fill="#def4ff" opacity=".68">
				<circle cx="93" cy="69" r="1.4"/><circle cx="192" cy="54" r="1.1"/>
				<circle cx="238" cy="111" r="1.6"/><circle cx="48" cy="156" r="1.6"/>
				<circle cx="81" cy="219" r="1.4"/><circle cx="221" cy="218" r="1.2"/>
				<circle cx="118" cy="245" r="1"/><circle cx="163" cy="251" r="1.5"/>
				<circle cx="247" cy="176" r="1.2"/><circle cx="61" cy="102" r="1.2"/>
			</g>
			<g class="badge-animal" opacity=".9">${animals[portrait.code](id)}</g>
		</g>
		<path d="M34 88 A132 132 0 0 1 153 18 M222 260 A132 132 0 0 0 278 183" fill="none" stroke="url(#${id}-rim)" stroke-width="2"/>
		${mirror(`<path d="M4 150L16 146L23 150L16 154Z" fill="#ddf3ff"/>`)}
		${spark(150, 18, 0.83)}
		<path d="M150 291Q149 280 137 277Q143 270 149 274L150 281L152 274Q157 270 163 277Q152 280 150 291Z" fill="#d2e7f2"/>
	</svg>`;
}

export default function PortraitArtwork({
	code,
	active = true,
}: {
	code: string;
	active?: boolean;
}) {
	const id = useId();
	const svg = useMemo(
		() => portraitArtworkSvg(code, 600, 600, active, id),
		[active, code, id],
	);
	return (
		<div
			className="yr-portrait-art-canvas"
			dangerouslySetInnerHTML={{ __html: svg }}
		/>
	);
}

export function renderPortraitArtworkDataUrl(
	code: string,
	width: number,
	height: number,
) {
	const svg = portraitArtworkSvg(code, width, height, false);
	return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}
