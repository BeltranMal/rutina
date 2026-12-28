import type { ComponentChildren } from "preact";

const INK = "#1b2926";
export type Pose = "saluda" | "festeja" | "descansa";
const LABEL: Record<Pose, string> = { saluda: "Una pesa rusa con vincha te saluda", festeja: "La pesa rusa festeja con los brazos en alto", descansa: "La pesa rusa duerme" };

/** Trazo con contorno: brazos, piernas y dedos salen del mismo recurso. */
function Limb({ d, width, color }: { d: string; width: number; color: string }) {
  return <g fill="none" stroke-linecap="round" stroke-linejoin="round"><path d={d} stroke={INK} stroke-width={width + 11} /><path d={d} stroke={color} stroke-width={width} /></g>;
}

/** Guante abierto, con la muñeca en 0,0 y los dedos hacia arriba. */
function OpenHand({ x, y, turn = 0, flip = false }: { x: number; y: number; turn?: number; flip?: boolean }) {
  const fingers = "M-13 -28 L-20 -52 M-1 -31 L-2 -60 M11 -29 L16 -55 M-15 -13 L-34 -24";
  return (
    <g transform={`translate(${x} ${y}) rotate(${turn}) scale(${flip ? -1 : 1} 1)`}>
      <g stroke-linecap="round" fill="none"><path d={fingers} stroke={INK} stroke-width="23" /></g>
      <ellipse cx="0" cy="-18" rx="25" ry="24" fill="#fff" stroke={INK} stroke-width="6" />
      <g stroke-linecap="round" fill="none"><path d={fingers} stroke="#fff" stroke-width="12.5" /></g>
      <path d="M-15 1 Q0 9 15 1" stroke="#0e8a5b" stroke-width="11" stroke-linecap="round" fill="none" />
    </g>
  );
}

function Shoe({ x, flip = false }: { x: number; flip?: boolean }) {
  return (
    <g transform={`translate(${x} 0) scale(${flip ? -1 : 1} 1)`}>
      <Limb d="M0 350 V384" width={21} color="#f0a400" />
      <path d="M-15 372 H15 V384 H-15Z" fill="#fff" stroke={INK} stroke-width="5" stroke-linejoin="round" />
      <path d="M-19 384 Q0 392 17 382 Q28 396 48 400 Q62 404 61 420 H-20 Q-24 402 -19 384Z" fill="#0e8a5b" stroke={INK} stroke-width="6" stroke-linejoin="round" />
      <path d="M-22 414 H62 Q64 427 54 427 H-15 Q-24 427 -22 414Z" fill="#fff" stroke={INK} stroke-width="5.5" stroke-linejoin="round" />
      <path d="M14 396 l11 -5 M25 402 l10 -6" stroke="#fff" stroke-width="5" stroke-linecap="round" />
    </g>
  );
}

export function Mascot({ pose = "saluda" }: { pose?: Pose }) {
  const arm = "#f7b21a";
  let back: ComponentChildren = null, front: ComponentChildren = null;
  if (pose === "festeja") {
    back = <>
      <g class="m-cheer"><Limb d="M116 246 Q62 226 60 148" width={21} color={arm} /><OpenHand x={60} y={140} turn={-8} flip /></g>
      <g class="m-cheer"><Limb d="M344 246 Q398 226 400 148" width={21} color={arm} /><OpenHand x={400} y={140} turn={8} /></g>
    </>;
  } else {
    back = <Limb d="M112 262 Q58 276 66 318 Q72 336 104 330" width={21} color={arm} />;
    front = <path d="M96 312 Q124 304 130 320 Q134 340 112 344 Q90 344 88 330 Q87 316 96 312Z M112 313 Q121 320 117 330" fill="#fff" stroke={INK} stroke-width="6" stroke-linejoin="round" stroke-linecap="round" />;
    back = pose === "saluda"
      ? <>{back}<Limb d="M338 256 Q382 256 394 218" width={21} color={arm} /><g class="m-wave"><Limb d="M394 218 Q400 188 394 156" width={21} color={arm} /><OpenHand x={393} y={148} turn={4} /></g><path d="M338 256 Q382 256 394 218" fill="none" stroke={arm} stroke-width="21" stroke-linecap="round" /></>
      : <>{back}<Limb d="M348 262 Q402 276 394 318 Q388 336 356 330" width={21} color={arm} /></>;
    if (pose === "descansa") front = <>{front}<g transform="translate(460 0) scale(-1 1)">{front}</g></>;
  }
  return (
    <svg class={"mascot is-" + pose} viewBox="0 0 460 440" role="img" aria-label={LABEL[pose]}>
      <defs>
        <radialGradient id="m-body" cx=".36" cy=".3" r=".85"><stop offset="0" stop-color="#ffdc62" /><stop offset=".5" stop-color="#f9b81f" /><stop offset="1" stop-color="#e28a00" /></radialGradient>
        <linearGradient id="m-steel" x1="0" x2="1"><stop offset="0" stop-color="#dfe8e5" /><stop offset=".55" stop-color="#a9b9b4" /><stop offset="1" stop-color="#7d908a" /></linearGradient>
        <clipPath id="m-clip"><path d="M230 126 C314 126 358 184 358 250 C358 306 334 346 302 358 H158 C126 346 102 306 102 250 C102 184 146 126 230 126Z" /></clipPath>
      </defs>
      <ellipse class="m-shadow" cx="230" cy="426" rx="118" ry="11" />
      <Shoe x={186} flip /><Shoe x={274} />
      <g class="m-top">
        {back}
        <path d="M156 168 C132 84 158 44 230 44 S328 84 304 168" fill="none" stroke={INK} stroke-width="47" />
        <path d="M156 168 C132 84 158 44 230 44 S328 84 304 168" fill="none" stroke="url(#m-steel)" stroke-width="35" />
        <path d="M151 112 C153 72 178 52 222 50" fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round" opacity=".8" />
        <g clip-path="url(#m-clip)">
          <path d="M90 110 H370 V370 H90Z" fill="url(#m-body)" />
          <path d="M362 190 C366 300 300 346 150 344 L150 372 H372Z" fill="#c96f00" opacity=".35" />
          <path d="M92 206 Q230 152 368 206 V174 Q230 118 92 174Z" fill="#0e8a5b" />
          <path d="M92 195 Q230 141 368 195" fill="none" stroke="#fff" stroke-width="6" />
          <path d="M92 208 Q230 154 368 208" fill="none" stroke={INK} stroke-width="5" />
          <path d="M92 174 Q230 118 368 174" fill="none" stroke={INK} stroke-width="5" />
        </g>
        <path d="M230 126 C314 126 358 184 358 250 C358 306 334 346 302 358 H158 C126 346 102 306 102 250 C102 184 146 126 230 126Z" fill="none" stroke={INK} stroke-width="7" stroke-linejoin="round" />
        <g fill="#ff7a45" opacity=".55"><ellipse cx="150" cy="284" rx="19" ry="12" /><ellipse cx="310" cy="284" rx="19" ry="12" /></g>
        {pose === "saluda" ? <>
          <g class="m-eyes">{[186, 274].map((x) => <g key={x}><ellipse cx={x} cy="248" rx="17" ry="22" fill={INK} /><circle cx={x + 6} cy="239" r="7" fill="#fff" /><circle cx={x - 6} cy="257" r="3.5" fill="#fff" /></g>)}</g>
          <path d="M168 214 Q184 204 200 212 M262 208 Q278 198 293 209" fill="none" stroke={INK} stroke-width="7" stroke-linecap="round" />
        </> : pose === "festeja"
          ? <path d="M166 254 Q186 222 206 254 M254 254 Q274 222 294 254" fill="none" stroke={INK} stroke-width="10" stroke-linecap="round" />
          : <path d="M166 246 Q186 266 206 246 M254 246 Q274 266 294 246" fill="none" stroke={INK} stroke-width="9" stroke-linecap="round" />}
        {pose === "descansa"
          ? <ellipse cx="230" cy="296" rx="11" ry="9" fill="#7c1f1b" stroke={INK} stroke-width="6" />
          : <><path d="M192 280 Q230 292 268 280 Q266 328 230 328 Q194 328 192 280Z" fill="#7c1f1b" stroke={INK} stroke-width="6.5" stroke-linejoin="round" /><path d="M207 316 Q230 296 253 316 Q244 325 230 325 Q216 325 207 316Z" fill="#ff7d6b" /><path d="M199 285 Q230 293 261 285 L259 295 Q230 302 201 295Z" fill="#fff" /></>}
        {front}
      </g>
      {pose === "descansa" ? <g class="m-zzz" fill="none" stroke="var(--soft)" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"><path d="M346 128 h22 l-22 26 h22" /><path d="M384 78 h28 l-28 34 h28" /></g> : null}
    </svg>
  );
}
