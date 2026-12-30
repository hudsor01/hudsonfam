/**
 * Most of the book's recipes are written as one paragraph. Shown one sentence
 * to a step, they can be followed while cooking. Only the spaces between
 * sentences go: joining the steps with a space gives the paragraph back.
 *
 * A new step starts at a capital letter, so "No. 2 can" stays whole and a
 * closing "18 sandwiches." stays with the step before it, as does the
 * "Servings, 6." that ends many recipes.
 */
const NEXT_STEP = /(?<=[.!?]["')]?) +(?=["'(]?[A-Z])(?!Servings, \d)/;

/** Recipes that already list several steps are left as they are. */
export function toSteps(instructions: string[]): string[] {
  return instructions.length === 1 ? instructions[0].split(NEXT_STEP) : instructions;
}
