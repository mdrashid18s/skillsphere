/**
 * Everything an email needs from its one colour, so any colour can be chosen and the text stays readable.
 * The same rules as backend/app/Services/Email/Palette.php, which draws the real email. Change both.
 */

const WHITE = "#FFFFFF";
const INK = "#18202F";
/** The card of the dark design. */
const NIGHT = "#151E33";

const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) as [number, number, number];
const toHex = (v: number[]) =>
  `#${v
    .map((x) =>
      Math.round(x * 255)
        .toString(16)
        .padStart(2, "0"),
    )
    .join("")}`.toUpperCase();

const light = (hex: string) => {
  const [r, g, b] = rgb(hex).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: string, b: string) => {
  const [x, y] = [light(a) + 0.05, light(b) + 0.05];
  return Math.max(x, y) / Math.min(x, y);
};
const mix = (a: string, b: string, part: number) => {
  const to = rgb(b);
  return toHex(rgb(a).map((x, i) => x + (to[i]! - x) * part));
};

function toHsl(hex: string): [number, number, number] {
  const [r, g, b] = rgb(hex);
  const max = Math.max(r, g, b);
  const d = max - Math.min(r, g, b);
  const l = max - d / 2;
  if (d === 0) return [0, 0, l];
  const h = max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h / 6, d / (1 - Math.abs(2 * l - 1)), l];
}
const fromHsl = (h: number, s: number, l: number) =>
  toHex(
    [0, 8, 4].map((n) => {
      const k = (n + h * 12) % 12;
      return l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    }),
  );

/** White, or dark on a light colour. */
const on = (hex: string) => (contrast(WHITE, hex) >= 3 ? WHITE : INK);

/** Lighter or darker in small steps until it is good enough. */
function until(hex: string, step: number, good: (color: string) => boolean): string {
  const [h, s, start] = toHsl(hex);
  let l = start;
  let color = hex;
  while (!good(color) && l > 0 && l < 1) {
    l = Math.max(0, Math.min(1, l + step));
    color = fromHsl(h, s, l);
  }
  return color;
}

export interface Palette {
  /** Big areas and buttons, with text in `on`. */
  base: string;
  on: string;
  /** The square of the icon on the base. */
  glow: string;
  /** Pale backgrounds. */
  tint: string;
  /** Words in this colour on white or on the tint. */
  text: string;
  /** The same on the dark design. */
  night: string;
  nightOn: string;
}

export function palette(hex: string): Palette {
  const base = /^#[0-9A-F]{6}$/i.test(hex) ? hex.toUpperCase() : "#1C2541";
  const tint = mix(base, WHITE, 0.92);
  const night = until(base, 0.02, (c) => contrast(c, NIGHT) >= 2.6);
  return { base, on: on(base), glow: mix(base, on(base), 0.18), tint, text: until(base, -0.02, (c) => contrast(c, tint) >= 4.5), night, nightOn: on(night) };
}
