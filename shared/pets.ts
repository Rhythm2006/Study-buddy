export const PETS = ["cat", "pup", "bunny", "fox", "frog", "chick", "panda", "none"] as const;
export type Pet = typeof PETS[number];

export function petChoice(value: unknown): Pet {
  return PETS.find(pet => pet === value) ?? "none";
}
