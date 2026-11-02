// Google photo links end with a size, e.g. "...=w224-h224-p-k-no" (224×224 pixels).
// Many links in places.json are small like that, so they look blurry in our big card.
// Google returns the same photo in another size if we change that ending: "=w1200" → 1200 px wide.
// We only change the link when showing it; places.json stays as collected.

/** The photo link, asking Google for `width` pixels wide. Non-Google links are left alone. */
export function photoUrl(url: string, width: number): string {
  if (!url.startsWith("https://lh3.googleusercontent.com/")) return url;
  const withoutSize = url.replace(/=[^=/]*$/, ""); // drop the old size ending, if there is one
  return `${withoutSize}=w${width}`;
}
