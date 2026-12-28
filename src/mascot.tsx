/** La pila de placas de la app, con cara, saludando. */
export function Mascot() {
  return (
    <svg class="mascot" viewBox="0 0 320 300" role="img" aria-label="Un muñeco hecho de placas de gimnasio te saluda">
      <ellipse cx="160" cy="284" rx="92" ry="9" class="m-shadow" />
      <g class="m-limb">
        <path d="M130 236v36h-16M190 236v36h16" />
        <path d="M88 158c-26 6-34 26-24 46" />
      </g>
      <g class="m-wave">
        <path class="m-limb" d="M230 156c26-8 38-32 38-62" />
        <circle cx="268" cy="84" r="17" class="m-hand" />
      </g>
      <circle cx="66" cy="210" r="15" class="m-hand" />
      <g class="m-plate">
        <rect x="142" y="22" width="36" height="22" rx="8" />
        <rect x="88" y="40" width="144" height="88" rx="22" />
        <rect x="84" y="176" width="152" height="30" rx="8" />
        <rect x="84" y="210" width="152" height="30" rx="8" />
      </g>
      <path class="m-pin" d="M92 132h136a20 20 0 0 1 0 40H92a8 8 0 0 1-8-8v-24a8 8 0 0 1 8-8z" />
      <circle cx="226" cy="152" r="8" class="m-ink" />
      <g class="m-eyes"><circle cx="134" cy="78" r="8" class="m-ink" /><circle cx="186" cy="78" r="8" class="m-ink" /></g>
      <path class="m-smile" d="M142 96c8 13 28 13 36 0" />
    </svg>
  );
}
