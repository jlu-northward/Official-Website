import { useMemo } from "react";

type PortraitCode =
	"SCHOLAR" | "BRIDGE" | "CHRONICLER" | "VOICE" | "REVIEWER" | "REGULAR";

const palettes: Record<
	PortraitCode,
	{ ink: string; light: string; sky: string; robe: string }
> = {
	SCHOLAR: {
		ink: "#77cdec",
		light: "#d8f2f4",
		sky: "#153449",
		robe: "#244d64",
	},
	BRIDGE: { ink: "#d8b477", light: "#eee2bc", sky: "#263849", robe: "#46546c" },
	CHRONICLER: {
		ink: "#dfa57d",
		light: "#f3dcc2",
		sky: "#3d3446",
		robe: "#754953",
	},
	VOICE: { ink: "#ad9cda", light: "#e4e2f4", sky: "#30334e", robe: "#4a446f" },
	REVIEWER: {
		ink: "#dd9ab8",
		light: "#f7d5dd",
		sky: "#453344",
		robe: "#754663",
	},
	REGULAR: {
		ink: "#8cbdac",
		light: "#d8e9d6",
		sky: "#1e3b40",
		robe: "#315a59",
	},
};

const poses: Record<
	PortraitCode,
	{
		left: string;
		right: string;
		hands: string;
		hair: { back: string; front: string; strands: string; tips?: string };
		legs: string;
		legSeams: string;
		facing: "front" | "left" | "right";
		headTilt: number;
	}
> = {
	SCHOLAR: {
		left: "M245 303Q214 319 202 377L240 410 268 382 245 363 270 326Z",
		right: "M331 302Q359 326 371 377L332 411 309 383 334 363 306 326Z",
		hands:
			"M240 385q15-12 26 1l10 20-30 7-13-14Zm94 0q-15-12-26 1l-10 20 30 7 13-14Z",
		hair: {
			back: "M239 192C227 169 239 141 258 132 285 119 319 125 337 145Q353 164 348 193L355 214Q340 214 329 200L249 202 237 221Z",
			front:
				"M236 190C230 166 241 141 265 132 287 123 315 130 331 144Q346 159 348 181L352 209Q337 206 330 187L325 173Q320 194 301 205L307 178Q291 197 273 205L282 182Q265 197 249 211L255 183 239 201Z",
			strands:
				"M247 166Q255 139 281 138M292 137Q316 140 329 160M295 151Q286 174 269 185",
		},
		legs: "M249 524Q246 571 254 610L247 708H277L288 608 291 529ZM294 529 303 612 316 708H346L334 607 332 524Z",
		legSeams: "M269 557 273 608 262 674M314 557 319 605 332 678",
		facing: "front",
		headTilt: 3,
	},
	BRIDGE: {
		left: "M248 302Q213 306 194 337L162 304 142 322 186 373Q208 380 271 329Z",
		right: "M329 300Q366 291 387 267L416 233 437 253Q415 300 386 319L342 338Z",
		hands:
			"M154 312l-16-17q-9-13-2-19l19 16 4-25q8-7 10 6l-1 40Zm263-70 11-25q8-12 14-7l-9 26 20-14q11-1 7 9l-25 24Z",
		hair: {
			back: "M241 201 228 190 236 176 223 165 242 157Q246 133 274 128 311 118 335 143L350 154 340 161 352 180 340 178 344 204 328 219 317 185 251 207 236 224Z",
			front:
				"M237 178Q236 147 260 135 289 121 316 137L334 149 343 171 332 192 322 184 321 164Q306 186 284 197L291 175Q272 193 250 204L259 181 240 195 245 179Z",
			strands:
				"M249 156Q270 133 298 139M308 148 319 161M283 151Q274 169 259 177",
		},
		legs: "M247 521 229 584 194 708H225L268 601 288 531ZM293 529 319 582 360 708H394L351 575 333 520Z",
		legSeams: "M260 556 250 590 217 682M317 553 336 589 375 684",
		facing: "left",
		headTilt: -5,
	},
	CHRONICLER: {
		left: "M246 308Q221 324 206 366L253 407 275 383 243 355 270 328Z",
		right: "M331 306Q360 323 374 359L420 380 408 403 346 380 311 327Z",
		hands:
			"M253 385q17-7 27 9l5 13-32 8-12-14Zm149-3q12-9 23-2l13 15-15 13-22-8Z",
		hair: {
			back: "M240 201C228 177 237 146 257 134 281 119 311 124 330 145Q347 166 340 195L335 219 322 232 313 197 257 205 244 221Z",
			front:
				"M237 182C233 159 245 139 266 132 291 123 317 133 329 150Q338 166 336 195L330 211 322 196 320 172Q307 193 289 201L293 179Q275 194 254 207L261 185 244 198Z",
			strands:
				"M247 160Q258 137 283 138M296 137Q316 143 323 163M283 151 268 175",
		},
		legs: "M248 522Q224 545 242 565L285 595 280 708H310L315 585Q304 560 282 546L292 529ZM294 526Q345 522 365 551L354 610 340 708H312L326 597 330 571 304 563 280 544Z",
		legSeams: "M250 548 299 586 295 680M315 545 347 560 340 602 325 676",
		facing: "right",
		headTilt: 10,
	},
	VOICE: {
		left: "M246 304Q216 323 204 374L188 427 215 438 244 384 270 329Z",
		right: "M328 302Q358 315 368 349L398 322 360 247 337 257 361 317 339 323Z",
		hands:
			"M189 426q-9 16-4 30l12 17 15-9 4-27Zm151-169-11-22q-6-16 5-20l14 22 3-19q8-5 11 9l-3 22Z",
		hair: {
			back: "M240 208C226 183 232 150 254 135 278 118 310 124 329 143Q350 165 342 200L335 237 318 254 311 211 257 209 246 246 232 226Z",
			front:
				"M237 186Q231 154 255 137 280 120 307 134C331 145 342 166 337 192L333 214Q318 207 315 188L313 170Q301 190 284 200L287 178Q270 195 249 204L254 183 240 199Z",
			strands:
				"M244 163Q253 139 278 137M292 137Q315 141 325 163M277 151Q266 172 251 182",
			tips: "M240 191Q220 219 228 257 233 286 212 320Q247 309 253 274L258 206ZM330 181Q351 209 344 241 338 274 362 306Q325 297 318 266L316 208Z",
		},
		legs: "M251 525 250 584 264 635 258 708H287L293 629 282 574 292 531ZM296 529 302 597 331 708H361L334 588 331 522Z",
		legSeams: "M268 557 266 587 279 633 272 680M316 557 320 597 346 683",
		facing: "left",
		headTilt: 4,
	},
	REVIEWER: {
		left: "M246 304Q221 325 208 370L256 414 279 387 244 356 271 326Z",
		right:
			"M330 304Q355 313 371 340L394 296 418 308 392 372Q374 385 345 352L309 328Z",
		hands:
			"M257 390q15-8 28 6l3 17-31 9-12-16Zm138-87 1-19q2-13 10-11l4 23 12-14q11-4 9 8l-17 23Z",
		hair: {
			back: "M240 207C226 180 235 146 257 133 283 118 315 129 331 151Q347 174 339 204L333 239 315 251 309 211 257 213 248 240 232 227Z",
			front:
				"M238 187Q231 156 254 138 280 119 307 133C330 144 340 165 336 191L331 211Q320 205 316 187L313 168Q308 187 295 198L291 177Q279 195 267 202L268 181 250 207 254 184 241 200Z",
			strands:
				"M247 161Q258 138 282 137M294 138Q316 144 324 164M281 150 272 173",
			tips: "M241 189Q218 214 224 245 233 276 209 318Q243 307 253 271L259 205ZM329 186Q351 211 343 243 337 271 365 298Q326 293 317 262L315 207Z",
		},
		legs: "M250 524Q246 573 257 613L275 708H304L290 608 292 531ZM296 527Q317 567 306 605L280 708H310L338 608Q347 571 331 522Z",
		legSeams: "M267 556 272 607 289 677M318 553Q330 584 321 608L300 681",
		facing: "right",
		headTilt: -8,
	},
	REGULAR: {
		left: "M247 306Q220 323 208 365L253 405 279 383 247 355 271 329Z",
		right: "M329 303Q354 321 372 357L399 388 381 410 344 378 310 330Z",
		hands:
			"M253 384q15-10 29 4l6 16-28 13-20-18Zm128 6q9-10 21-3l9 19-13 18-19-10Z",
		hair: {
			back: "M240 204Q224 181 239 155C248 137 264 128 287 128Q319 127 337 151 351 171 343 197L348 216 329 215 317 192 253 209 239 223Z",
			front:
				"M237 184Q232 155 256 138 282 122 309 137C330 148 339 166 337 188L334 210 323 201 317 178Q306 193 289 201L294 180Q276 197 257 207L261 185 242 203Z",
			strands:
				"M245 163Q257 140 282 139M296 141Q317 146 326 166M282 151 267 177",
		},
		legs: "M250 524 244 579 216 708H247L279 593 291 531ZM295 528 310 589 319 708H350L341 581 331 522Z",
		legSeams: "M267 557 261 588 234 679M316 554 326 587 335 680",
		facing: "front",
		headTilt: -6,
	},
};

function star(x: number, y: number, radius: number, color: string) {
	return `<path d="M${x} ${y - radius}Q${x} ${y} ${x + radius} ${y}Q${x} ${y} ${x} ${y + radius}Q${x} ${y} ${x - radius} ${y}Q${x} ${y} ${x} ${y - radius}Z" fill="${color}"/>`;
}

function ornament(code: PortraitCode, ink: string, light: string) {
	switch (code) {
		case "SCHOLAR":
			return `<g transform="translate(292 389) rotate(-5)" stroke="${ink}" stroke-width="1.5" stroke-linejoin="round">
   <path d="M0-20Q-34-40-77-21L-69 35Q-32 18 0 40 32 18 69 35L77-21Q34-40 0-20Z" fill="#172c3b"/>
   <path d="M0-15Q-34-34-70-17L-63 27Q-28 14 0 33 28 14 63 27L70-17Q34-34 0-15Z" fill="${light}"/>
   <path d="M0-15V33M-57-8-14 0M-54 1-14 9M-52 10-13 18M14 0 57-8M14 9 54 1M13 18 52 10" fill="none" stroke="#8b8674"/>
   <path d="M34 22 31 46 38 41 45 46 43 22" fill="${ink}" stroke="none"/></g>`;
		case "BRIDGE":
			return `<g fill="none" stroke="${light}" stroke-width="1.7"><path d="M151 281C112 153 172 87 353 93Q452 104 444 219"/><path d="M155 279Q234 403 437 231" opacity=".6"/><path d="M153 281Q309 338 434 225" stroke="${ink}"/></g>${[
				[141, 236],
				[156, 173],
				[200, 122],
				[365, 97],
				[409, 123],
				[436, 168],
			]
				.map(([x, y], i) => star(x, y, 4 + (i % 2) * 2, light))
				.join("")}`;
		case "CHRONICLER":
			return `<g><path d="M80 439H516L541 455H60Z" fill="#aa856b"/><path d="M76 455H524V468H76Z" fill="#453340"/><path d="M283 423 389 423 422 443H298Z" fill="${light}"/><path d="M317 429 376 429M328 435H394" stroke="#8d7d78"/><path d="m424 380-35 59" stroke="${ink}" stroke-width="4"/><path d="m387 439-4 10 9-7" fill="${light}"/></g>`;
		case "VOICE":
			return `<g fill="none" stroke="${ink}" stroke-width="1.3" opacity=".75"><path d="M371 180Q444 191 446 255M383 156Q471 176 472 260M399 132Q502 163 499 266"/></g>${[0, 1, 2, 3, 4].map((i) => star(404 + i * 19, 173 + i * 19, 3 + (i % 2), light)).join("")}`;
		case "REVIEWER":
			return `<g class="portrait-prism"><path d="m411 213 29 43-33 40-23-43Z" fill="${light}" opacity=".9"/><path d="m411 213-8 43 37 0-33 40-4-40-19-3Z" fill="${ink}"/><path d="m411 213-8 43 4 40M384 253 440 256" stroke="#fff5dc" fill="none" stroke-width="1.3"/><path d="m442 250 73-52M444 258 80 387M435 271 491 320" fill="none" stroke="${ink}" opacity=".6"/></g>`;
		case "REGULAR":
			return `<g class="portrait-lantern"><path d="M392 418Q390 442 402 442 414 442 412 421" fill="none" stroke="${light}" stroke-width="2"/><path d="m375 449 13-11h26l15 11-7 61h-39Z" fill="#142e34" stroke="${ink}" stroke-width="2"/><path d="m385 457 5 43h23l6-43Z" fill="${light}"/><path d="m402 449v58M379 449h46M382 510h42" stroke="${ink}" stroke-width="3"/><ellipse cx="401" cy="482" rx="39" ry="48" fill="url(#portrait-${code}-glow)"/></g>`;
	}
}

function openBook(
	x: number,
	y: number,
	scale: number,
	angle: number,
	ink: string,
	light: string,
) {
	return `<g transform="translate(${x} ${y}) rotate(${angle}) scale(${scale})" stroke="${ink}" stroke-width="1.6" stroke-linejoin="round">
 <path d="M0-18Q-28-36-62-19L-57 31Q-25 18 0 36 25 18 57 31L62-19Q28-36 0-18Z" fill="#102537"/>
 <path d="M0-13Q-27-29-55-15L-51 23Q-24 13 0 30 24 13 51 23L55-15Q27-29 0-13Z" fill="${light}" fill-opacity=".85"/>
 <path d="M0-13V30M-45-8-12 0M-44 1-12 9M-42 10-12 18M12 0 45-8M12 9 44 1M12 18 42 10" fill="none" stroke="#4b6770" stroke-width="1.2"/>
 </g>`;
}

function manuscript(
	x: number,
	y: number,
	scale: number,
	angle: number,
	ink: string,
	light: string,
) {
	return `<g transform="translate(${x} ${y}) rotate(${angle}) scale(${scale})" stroke-linejoin="round">
 <path d="M-27-37H15L29-23V37H-27Z" fill="${light}" fill-opacity=".83" stroke="${ink}" stroke-width="1.5"/>
 <path d="M15-37V-23H29M-17-15H17M-17-5H12M-17 5H18M-17 15H6M-17 25H15" stroke="#6c6d78" stroke-width="1.4"/>
 </g>`;
}

/** 环境与人物各有完整主体；前景延伸到人物身前，形成同一空间。 */
function environment(code: PortraitCode, ink: string, light: string) {
	const glow = `url(#portrait-${code}-glow)`;
	switch (code) {
		case "SCHOLAR": {
			const shelves = [72, 434]
				.map(
					(
						x,
						side,
					) => `<g transform="translate(${x} ${side ? 270 : 248})" stroke="${ink}" stroke-width="1.4">
 <path d="M0 298V25Q48-25 96 25V298Z" fill="#142e40"/><path d="M8 290V29Q48-12 88 29V290M1 98H95M1 194H95M1 287H95" fill="none"/>
 ${[0, 1, 2]
		.map((row) =>
			[0, 1, 2, 3, 4]
				.map((col) => {
					const h = 40 + ((row * 19 + col * 11 + side * 7) % 27);
					return `<g transform="translate(${12 + col * 15} ${96 + row * 94 - h})"><rect width="11" height="${h}" rx="2" fill="${col % 2 ? light : ink}" fill-opacity="${col % 2 ? ".36" : ".24"}"/><path d="M2 8H9M2 ${h - 8}H9" opacity=".7"/></g>`;
				})
				.join(""),
		)
		.join("")}
 </g>`,
				)
				.join("");
			return {
				back: `<g class="portrait-library">
 <circle cx="293" cy="248" r="190" stroke="${ink}" stroke-opacity=".4" stroke-width="2"/><path d="M118 266Q153 83 351 97M417 110Q505 167 480 292" stroke="${light}" stroke-opacity=".35"/>
 <g stroke="${ink}" opacity=".6"><path d="M293 58V76M147 112 160 126M431 112 419 126M91 248H109M477 248H495"/><circle cx="293" cy="248" r="183" stroke-dasharray="1 15"/></g>
 ${shelves}
 <path d="M107 222C45 289 139 336 227 375M466 202C525 286 448 333 354 372" stroke="${ink}" stroke-opacity=".6" stroke-dasharray="3 7"/>
 ${openBook(145, 190, 0.75, -18, ink, light)}${openBook(451, 203, 0.65, 17, ink, light)}
 <g stroke="${ink}" opacity=".7"><circle cx="445" cy="124" r="22"/><path d="M445 108V124L458 130M437 99H453M445 99V93"/></g>
 </g>`,
				front: `<g stroke="${ink}" stroke-width="1.5"><path d="M74 615 180 600 207 616 100 635Z" fill="#21495b"/><path d="M74 615V628L100 649 207 630V616M100 635V649" fill="#142e40"/><path d="M82 603 183 589 199 601 95 618Z" fill="${light}" fill-opacity=".6"/><path d="M83 604V612M96 618 198 603"/></g>
 ${openBook(458, 571, 0.72, -12, ink, light)}<path d="M414 593Q389 623 407 649M447 596Q439 618 451 633" stroke="${ink}" opacity=".5"/>`,
			};
		}
		case "BRIDGE":
			return {
				back: `<g class="portrait-star-bridge">
 <path d="M54 542Q126 510 188 530L170 560 111 581 66 561ZM416 510Q478 480 546 509L529 541 475 559 433 540Z" fill="#35434e" stroke="${ink}" stroke-width="1.6"/>
 <path d="M82 545V339H109V545M105 545V302H137V533M466 514V299H492V514M490 512V336H516V512" fill="#223447" stroke="${ink}" stroke-opacity=".75"/>
 <path d="M74 339 95 308 117 339M97 302 121 267 145 302M458 299 479 266 500 299M483 336 503 308 523 336" fill="${ink}" fill-opacity=".5" stroke="${ink}"/>
 <path d="M73 605Q296 437 530 605V634Q296 478 73 634Z" fill="#33434f" stroke="${ink}" stroke-width="2"/>
 <path d="M73 591Q296 423 530 591M73 577Q296 409 530 577" stroke="${light}" opacity=".7"/>
 <g stroke="${ink}" opacity=".65"><path d="M96 562V590M130 543V568M168 526V548M426 526V548M466 545V570M504 566V590M89 354H101M114 321H128M473 319H485M498 352H510"/></g>
 <path d="M95 308C71 219 147 142 227 126M365 116C462 131 531 203 503 308M121 266Q149 79 357 90" stroke="${ink}" stroke-opacity=".55" stroke-dasharray="4 7"/>
 <g fill="#182c3c" stroke="${light}"><circle cx="107" cy="227" r="8"/><circle cx="172" cy="157" r="6"/><circle cx="398" cy="133" r="7"/><circle cx="480" cy="218" r="9"/></g>
 ${star(121, 270, 9, light)}${star(480, 268, 9, light)}
 </g>`,
				front: `<path d="M47 620Q155 545 244 601T553 570" stroke="${ink}" stroke-opacity=".7" stroke-width="2"/><path d="M47 636Q155 561 244 617T553 586" stroke="${ink}" stroke-opacity=".25" stroke-width="8"/>
 ${[
		[85, 601],
		[164, 581],
		[414, 610],
		[507, 587],
 ]
		.map(
			([x, y]) =>
				`<circle cx="${x}" cy="${y}" r="18" fill="${glow}"/>${star(x, y, 6, light)}`,
		)
		.join("")}`,
			};
		case "CHRONICLER":
			return {
				back: `<g class="portrait-writing-room">
 <path d="M164 350V200a128 128 0 0 1 256 0V350" fill="#453743" fill-opacity=".45" stroke="${ink}" stroke-width="2"/><path d="M177 333V200a115 115 0 0 1 230 0V333M175 200H408M292 84V129" stroke="${ink}" opacity=".45"/>
 <path d="M92 431H158L143 416H118L120 328 161 286M111 323 159 274" fill="#4f3c42" stroke="${ink}" stroke-width="3"/>
 <path d="M135 287Q145 252 177 253L197 280Q166 301 135 287Z" fill="${ink}" stroke="${light}"/><ellipse cx="167" cy="328" rx="70" ry="73" fill="${glow}"/>
 <path d="M392 101C506 127 535 227 456 298S440 416 496 431" stroke="${ink}" stroke-opacity=".5" stroke-dasharray="3 8"/>
 ${manuscript(149, 188, 0.8, -21, ink, light)}${manuscript(449, 167, 0.9, 14, ink, light)}${manuscript(480, 301, 0.65, -12, ink, light)}
 <path d="M447 390Q435 358 450 336 468 315 480 300Q488 340 460 367Z" fill="${light}" fill-opacity=".7" stroke="${ink}"/><path d="M449 392 473 318M450 354 468 341" stroke="${ink}"/>
 <path d="M432 405H460L469 429H424Z" fill="#1b2332" stroke="${ink}"/><path d="M435 401H458V408H435Z" fill="${ink}"/>
 </g>`,
				front: `<g stroke="${ink}" stroke-width="1.5"><path d="M91 468 78 624H95L111 468M505 468 521 624H537L525 468" fill="#3e303b"/><path d="M77 604Q147 561 222 596L203 645Q144 615 86 643Z" fill="${light}" fill-opacity=".75"/><path d="M91 606Q146 579 207 603M94 617Q145 591 199 615M103 628Q142 610 173 619" stroke="#877772"/><path d="M413 567Q466 542 520 576L514 627Q464 600 416 619Z" fill="#64464d"/><path d="M424 578Q465 561 508 583M424 589Q465 572 508 594"/></g>`,
			};
		case "VOICE": {
			const notes = [
				[137, 179, 0.9, -16],
				[448, 177, 1.1, 14],
				[101, 360, 0.8, -8],
				[480, 430, 0.9, 17],
			]
				.map(
					([x, y, s, a]) =>
						`<g transform="translate(${x} ${y}) rotate(${a}) scale(${s})" fill="${light}" stroke="${ink}" stroke-width="2"><path d="M0 27V-21L35-30V16H31V-18L4-11V27Z"/><ellipse cx="-7" cy="29" rx="11" ry="7" transform="rotate(-20 -7 29)"/><ellipse cx="24" cy="18" rx="11" ry="7" transform="rotate(-20 24 18)"/></g>`,
				)
				.join("");
			return {
				back: `<g class="portrait-resonance-garden">
 <path d="M61 270C139 160 173 300 220 199M367 155C441 111 489 224 545 176M51 287C139 177 173 317 220 216M367 172C441 128 489 241 545 193M51 304C139 194 173 334 220 233M367 189C441 145 489 258 545 210" stroke="${ink}" stroke-opacity=".5"/>
 <g stroke="${ink}" stroke-width="1.6"><path d="M89 558V399Q98 373 109 397V555M116 548V348Q126 322 135 346V546M143 531V376Q153 350 162 375V528M453 529V377Q464 350 473 376V538M480 546V341Q490 314 500 340V553M506 556V397Q517 373 526 399V560" fill="#30354d"/><path d="M90 416H109M116 365H135M143 393H162M453 394H473M480 358H500M506 415H526"/></g>
 <path d="M72 560Q292 484 532 565V652H63Z" fill="#192c3e"/><g stroke="${ink}" opacity=".5"><ellipse cx="292" cy="592" rx="227" ry="51"/><ellipse cx="292" cy="592" rx="203" ry="38"/></g>
 ${notes}<path d="M185 100Q293 58 402 107" stroke="${ink}" opacity=".5"/>
 </g>`,
				front: `<g stroke="${ink}" fill="none"><ellipse cx="292" cy="616" rx="222" ry="37" opacity=".7"/><ellipse cx="292" cy="616" rx="189" ry="24" opacity=".5"/><path d="M70 589Q108 552 147 581T211 574M394 580Q438 547 491 582T548 577" stroke-width="2" opacity=".7"/></g>${star(129, 584, 8, light)}${star(455, 579, 7, light)}`,
			};
		}
		case "REVIEWER":
			return {
				back: `<g class="portrait-prism-gallery" stroke="${ink}" stroke-linejoin="round">
 <path d="M69 500V249L105 228 142 249V500M459 500V248L495 226 533 248V500" fill="#3b3044" stroke-width="2"/><path d="M81 483V258L105 245 129 259V483M471 484V258L495 244 520 258V484" opacity=".5"/>
 <path d="M90 473V297L119 280V458ZM483 459V296L509 280V473Z" fill="${ink}" fill-opacity=".14"/>
 <g transform="rotate(-16 160 170)"><path d="M119 122H200V216H119Z" fill="#2d2c3d" stroke-width="3"/><path d="M128 131H191V207H128Z"/><path d="M129 191 149 166 162 180 175 157 191 185V207H129Z" fill="${ink}" fill-opacity=".3"/><circle cx="149" cy="149" r="8" fill="${light}" fill-opacity=".5"/></g>
 <g transform="rotate(14 441 142)"><path d="M407 102H477V183H407Z" fill="#302c3e" stroke-width="3"/><path d="M415 110H469V175H415Z"/><circle cx="442" cy="142" r="20"/><path d="M422 142H462M442 122V162" opacity=".5"/></g>
 <path d="M75 538 130 498 181 537 128 558ZM432 539 479 499 534 539 485 560Z" fill="#5a3e53" stroke-width="2"/><path d="M93 548V610H161V547M447 548V610H519V550" fill="#362d40"/>
 <path d="M130 406 160 455 130 498 101 455Z" fill="${light}" fill-opacity=".6"/><path d="M130 406V498L160 455H101Z" fill="${ink}" fill-opacity=".65"/><path d="M481 409 509 457 479 499 453 458Z" fill="${ink}" fill-opacity=".55"/>
 <path d="M66 280 165 315 221 286M443 277 531 325M80 299 166 331 222 304M447 295 531 343" stroke="${light}" opacity=".35"/><path d="M162 97Q292 54 389 94" opacity=".5"/>
 </g>`,
				front: `<g stroke="${ink}" stroke-width="1.5"><path d="M71 632 177 592 210 607 104 652Z" fill="#52394e"/><path d="M417 607 491 581 543 620 471 650Z" fill="#392f43"/><path d="M436 618 458 581 485 614 466 646Z" fill="${light}" fill-opacity=".6"/><path d="M458 581 456 616 466 646 485 614 456 616 436 618" fill="${ink}" fill-opacity=".5"/></g>`,
			};
		case "REGULAR":
			return {
				back: `<g class="portrait-lantern-campus">
 <path d="M81 552V295H169V552M422 551V310H531V553" fill="#203d44" stroke="${ink}" stroke-width="1.5"/><path d="M69 295 125 244 183 295ZM408 310 475 254 544 310Z" fill="#31504c" stroke="${ink}"/><path d="M104 276V231H145V277M114 231V199H135V231" fill="#2a4748" stroke="${ink}"/><path d="M108 199 125 177 141 199Z" fill="${ink}" fill-opacity=".6"/>
 ${[0, 1, 2, 3].map((row) => [0, 1, 2].map((col) => `<g fill="${light}" fill-opacity="${(row + col) % 3 === 0 ? ".85" : ".24"}"><path d="M${94 + col * 25} ${321 + row * 49}h12v23h-12ZM${437 + col * 29} ${337 + row * 46}h15v22h-15Z"/></g>`).join("")).join("")}
 <circle cx="125" cy="264" r="12" fill="#17313a" stroke="${ink}"/><path d="M125 255V264L132 267" stroke="${light}"/>
 <path d="M79 220V162M146 173V121M442 186V114M516 236V176" stroke="${ink}" opacity=".6"/>
 ${[
		[79, 220, 0.65],
		[146, 173, 0.5],
		[442, 186, 0.85],
		[516, 236, 0.55],
 ]
		.map(
			([x, y, s]) =>
				`<g transform="translate(${x} ${y}) scale(${s})"><ellipse rx="39" ry="46" fill="${glow}"/><path d="M-19-15-11-24H11L19-15 14 24H-14Z" fill="#203e42" stroke="${ink}" stroke-width="2"/><path d="M-11-9H11L8 17H-8Z" fill="${light}" fill-opacity=".85"/><path d="M0-15V23M-18-15H18" stroke="${ink}" stroke-width="2"/></g>`,
		)
		.join("")}
 <path d="M81 579Q142 527 206 565M405 561Q472 525 542 578" stroke="${ink}" opacity=".4"/><path d="M395 98Q417 118 444 96 425 137 396 118Z" fill="${light}" fill-opacity=".5"/>
 </g>`,
				front: `<path d="M115 678Q159 610 236 581M484 678Q446 610 357 578" stroke="${ink}" stroke-opacity=".5" stroke-width="2"/><path d="M155 658 210 648M173 632 224 625M398 645 454 658M382 621 434 631" stroke="${ink}" stroke-opacity=".3"/><g fill="${light}" opacity=".55"><ellipse cx="180" cy="604" rx="4" ry="8" transform="rotate(32 180 604)"/><ellipse cx="192" cy="618" rx="4" ry="8" transform="rotate(32 192 618)"/></g>`,
			};
	}
}

/** 六类人物插画共用构图与画笔，每类以不同姿态、发型、服装和道具表达身份。 */
export function portraitArtworkSvg(
	code: string,
	width: number,
	height: number,
	animated = false,
): string {
	const id = Object.hasOwn(palettes, code) ? (code as PortraitCode) : "VOICE";
	const { ink, light, sky, robe } = palettes[id];
	const pose = poses[id];
	const prefix = `portrait-${id}`;
	const scene = environment(id, ink, light);
	const snow = Array.from({ length: 55 }, (_, i) => {
		const x = 48 + ((i * 137 + id.charCodeAt(0) * 17) % 506);
		const y = 65 + ((i * 83 + id.charCodeAt(1) * 11) % 580);
		return `<circle cx="${x}" cy="${y}" r="${i % 7 === 0 ? 1.8 : 0.75}" fill="${light}" opacity="${0.16 + (i % 4) * 0.12}"/>`;
	}).join("");
	const faceTurn = `rotate(${pose.headTilt} 292 271)${pose.facing === "left" ? " translate(584 0) scale(-1 1)" : ""}`;
	const faceOutline =
		pose.facing === "front"
			? "M254 157C270 139 309 138 328 156Q345 175 340 205C338 228 325 245 306 253Q299 264 307 285H274Q281 266 274 253C255 246 243 229 242 209Q237 177 254 157Z"
			: "M255 150C274 135 308 137 327 156Q342 174 337 200Q336 212 342 219L349 227Q352 231 344 234L338 235Q336 239 340 242L336 247 335 252Q332 261 319 262L308 263Q303 273 310 285H274Q281 267 274 253C253 247 241 231 240 210Q236 172 255 150Z";
	return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="32 40 536 640" fill="none" aria-hidden="true" preserveAspectRatio="xMidYMid meet">
 <defs>
  <linearGradient id="${prefix}-sky" x1="50" y1="0" x2="550" y2="720" gradientUnits="userSpaceOnUse"><stop stop-color="${sky}"/><stop offset="1" stop-color="#0b172a"/></linearGradient>
  <linearGradient id="${prefix}-robe" x1="218" y1="270" x2="380" y2="589" gradientUnits="userSpaceOnUse"><stop stop-color="${robe}"/><stop offset="1" stop-color="#111c30"/></linearGradient>
  <linearGradient id="${prefix}-trousers" x1="240" y1="530" x2="340" y2="710" gradientUnits="userSpaceOnUse"><stop stop-color="${robe}"/><stop offset=".42" stop-color="#1b2b3f"/><stop offset="1" stop-color="#0c192a"/></linearGradient>
  <linearGradient id="${prefix}-hair" x1="252" y1="120" x2="340" y2="206" gradientUnits="userSpaceOnUse"><stop stop-color="${light}"/><stop offset="1" stop-color="${ink}"/></linearGradient>
  <radialGradient id="${prefix}-glow"><stop stop-color="${light}" stop-opacity=".45"/><stop offset="1" stop-color="${ink}" stop-opacity="0"/></radialGradient>
  <clipPath id="${prefix}-clip"><path d="M32 680V297a268 268 0 0 1 536 0V680Z"/></clipPath>
 </defs>
 ${animated ? `<style>@keyframes portrait-breathe{50%{transform:translateY(-3px)}}@keyframes portrait-drift{50%{transform:translate(4px,-3px) rotate(.8deg)}}@keyframes portrait-hair-sway{50%{transform:rotate(.8deg)}}@keyframes portrait-light{50%{opacity:.48}}.portrait-character{animation:portrait-breathe 6s ease-in-out infinite}.portrait-cape{animation:portrait-drift 8s ease-in-out infinite;transform-origin:300px 300px}.portrait-hair-tips{animation:portrait-hair-sway 8s ease-in-out infinite;transform-origin:292px 185px}.portrait-lantern,.portrait-prism{animation:portrait-breathe 5s ease-in-out infinite}.portrait-stars{animation:portrait-light 5s ease-in-out infinite}@media(prefers-reduced-motion:reduce){svg *{animation:none!important}}</style>` : ""}
 <g clip-path="url(#${prefix}-clip)">
 <path d="M0 0H600V720H0Z" fill="url(#${prefix}-sky)"/>
 <circle cx="302" cy="220" r="169" fill="url(#${prefix}-glow)" opacity=".45"/>
 <path d="M-55 206Q18 154 111 196T266 164M406 119Q503 151 635 69M-19 532Q72 483 147 519M411 550Q536 501 624 543" stroke="${light}" stroke-width="26" opacity=".035"/>
 <g stroke="${ink}" opacity=".25"><circle cx="293" cy="213" r="89"/><circle cx="293" cy="213" r="96"/><path d="M293 106v21M293 299v20M186 213h20M380 213h21M219 139l14 14M352 273l15 15M219 287l14-14M353 152l14-14"/></g>
 <path d="M0 627Q86 601 169 632T353 620T600 636V720H0Z" fill="#182b3c"/><path d="M-15 655Q133 618 247 650T604 650" stroke="${ink}" opacity=".3"/>
 <g class="portrait-stars">${snow}</g>
 <g class="portrait-environment-back" stroke-linecap="round" stroke-linejoin="round">${scene.back}</g>
 <g class="portrait-character">
 <path class="portrait-cape" d="M248 285Q198 285 154 341 106 404 51 413 121 447 94 506 169 478 154 570 235 553 253 481L333 493Q399 565 538 584 464 522 501 484 415 433 401 359 366 284 325 283Z" fill="#102132" stroke="${ink}" stroke-width="1.5"/>
 <path class="portrait-cape" d="M334 302Q377 370 393 433T509 555M240 307Q190 384 159 413T134 488" stroke="${ink}" opacity=".55" stroke-width="2"/>
 <g class="portrait-legs" fill="url(#${prefix}-trousers)" stroke="${ink}" stroke-opacity=".65" stroke-width="1.6" stroke-linejoin="round">
 <path d="${pose.legs}"/>
 <path d="${pose.legSeams}" fill="none" opacity=".4"/>
 </g>
 <path d="M252 283 221 321 235 388Q231 458 204 548 238 577 290 559 337 580 380 548 344 456 342 388L355 322 325 283Z" fill="url(#${prefix}-robe)" stroke="${ink}" stroke-width="1.8"/>
 <path d="m256 294 34 32 34-32-7-20h-53Z" fill="#071324"/>
 <path d="m251 285 39 38 38-38 14 27-38 37-14-17-16 17-36-38Z" fill="${light}" stroke="${ink}" stroke-width="1.6"/>
 <path d="M290 338V549M259 361q-5 106-28 170M320 362q4 105 29 168" stroke="${ink}" stroke-width="1.4" opacity=".6"/>
 <path d="M235 390Q291 410 343 390L346 408Q291 426 232 407Z" fill="${ink}"/>
 <path d="m279 395 13-10 13 12-13 15Z" fill="${light}" stroke="#806d53"/>
 <path d="M215 541Q256 561 290 545 337 565 367 541M222 528Q254 546 271 538M314 539l43-13" stroke="${ink}" stroke-width="2"/>
 <path d="${pose.left}" fill="url(#${prefix}-robe)" stroke="${ink}" stroke-width="1.6"/>
 <path d="${pose.right}" fill="url(#${prefix}-robe)" stroke="${ink}" stroke-width="1.6"/>
 <path d="${pose.hands}" fill="#081321" stroke="${ink}" stroke-width="1"/>
 <g class="portrait-head" transform="${faceTurn}">
 <g fill="url(#${prefix}-hair)" stroke="${ink}" stroke-width="1.2" stroke-linejoin="round">
 ${pose.hair.tips ? `<path class="portrait-hair-tips" d="${pose.hair.tips}"/>` : ""}
 <path class="portrait-hair" d="${pose.hair.back}"/>
 </g>
 <path class="portrait-face" d="${faceOutline}" fill="#091724" stroke="${ink}" stroke-opacity=".45" stroke-width="1.1" stroke-linejoin="round"/>
 <path class="portrait-hair" d="${pose.hair.front}" fill="url(#${prefix}-hair)" stroke="${ink}" stroke-width="1.2" stroke-linejoin="round"/>
 <path d="${pose.hair.strands}" stroke="${light}" stroke-opacity=".5" stroke-width="1.5" stroke-linecap="round"/>
 <path d="m273 141-12-25 22 11 13-31 11 31 23-12-9 27Z" fill="${ink}" stroke="${light}" stroke-width="1.3"/>
 ${star(296, 114, 4, light)}
 </g>
 ${ornament(id, ink, light)}
 </g>
 <g class="portrait-environment-front" stroke-linecap="round" stroke-linejoin="round">${scene.front}</g>
 <g fill="none" stroke="${ink}" opacity=".7"><path d="M53 680V297a247 247 0 0 1 494 0V680M44 680V297a256 256 0 0 1 512 0V680"/><path d="m67 626 14 16-14 16-14-16Zm466 0 14 16-14 16-14-16Z"/><path d="M73 674H527"/></g>
 ${star(300, 49, 10, ink)}${star(119, 334, 8, light)}${star(479, 405, 6, ink)}
 </g></svg>`;
}

export default function PortraitArtwork({
	code,
	active = true,
}: {
	code: string;
	active?: boolean;
}) {
	const markup = useMemo(
		() => portraitArtworkSvg(code, 600, 720, active),
		[code, active],
	);
	return (
		<div
			className="yr-portrait-art-canvas"
			aria-hidden="true"
			dangerouslySetInnerHTML={{ __html: markup }}
		/>
	);
}

export function renderPortraitArtworkDataUrl(
	code: string,
	width: number,
	height: number,
): string {
	return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(portraitArtworkSvg(code, width, height))}`;
}
