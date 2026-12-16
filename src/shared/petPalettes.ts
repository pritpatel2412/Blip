export type PetPaletteTuple = [string, string, string, string, string];

export const PET_LEVEL_COLORS: Record<string, PetPaletteTuple> = {
  cat: ['#1A1A22', '#A34733', '#CF563B', '#FF6B4A', '#FFAD91'], // Mochi: coral
  capybara: ['#1A1A22', '#9A5416', '#C9701B', '#F9942A', '#FFC478'], // Yuzu: citrus tangerine
  axolotl: ['#1A1A22', '#AD3E6E', '#D95189', '#FA6AA2', '#FFB0CF'], // Pip: sakura pink
  boba: ['#1A1A22', '#996024', '#C47E30', '#EEA048', '#FAD093'], // Boba: caramel milk tea
  dragon: ['#1A1A22', '#266E4C', '#349467', '#4DC48A', '#97E8BF'], // Minty: mint emerald
  eyeball: ['#1A1A22', '#7055B5', '#8C6EE0', '#A78BFA', '#D1C1FF'], // Blinky: iris violet
  raccoon: ['#1A1A22', '#8B6810', '#B58918', '#E5B429', '#FCE07A'], // Bandit: star gold
  tardigrade: ['#1A1A22', '#7C4DB5', '#9A63DF', '#B884FC', '#DEC2FF'], // Cosmo: cosmic lavender
  mushroom: ['#1A1A22', '#1B6F82', '#2394AD', '#36C2E0', '#8DE5F7'], // Spore: glowshroom cyan
  pickle: ['#1A1A22', '#4D7317', '#669921', '#88C434', '#BCE87A'] // Sir Pickle: pickle lime
};

/**
 * Returns the WCAG-verified dark-theme palette tuple and primary accent for a pet ID.
 */
export function getPetThemeColors(petId: string): { accent: string; softAccent: string; levels: PetPaletteTuple } {
  const levels = PET_LEVEL_COLORS[petId] || PET_LEVEL_COLORS.cat;
  return {
    accent: levels[3],
    softAccent: levels[4],
    levels
  };
}
