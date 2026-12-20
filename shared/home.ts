export const gifts = ["drink", "blanket", "firefly", "pet", "note", "postcard"] as const;
export type Gift = (typeof gifts)[number];
export type Delivery = { t: "delivery"; kind: Gift; from: string; to: string; by: string; text: string };
export const themes = ["amber", "rose", "pine", "sakura"] as const;
export interface Home {
  minutes: number;
  theme: (typeof themes)[number];
  offset: number | null;
}
export function newHome(): Home {
  return { minutes: 0, theme: "amber", offset: null };
}
export function climate(now: number, offset: number) {
  const hour = ((((now / 60000 - offset) % 1440) + 1440) % 1440) / 60;
  const slot = Math.floor(now / 600000);
  const phase = (now % 600000) / 1000;
  const weather = ["drizzle", "snow", "fog", "leaves", "storm", "clear"][slot % 6];
  const night = hour < 6 || hour >= 19;
  let event = "";
  if (phase < 18) {
    event = ["owl", "fireflies", "plane", "spark", "star", "kitten", "aurora"][slot % 7];
    if (event === "star" && !night) event = "plane";
    if (event === "aurora" && !night) event = "fireflies";
    if (event === "kitten" && weather !== "drizzle" && weather !== "storm") event = "owl";
  }
  return { hour, phase, weather, event, night };
}
