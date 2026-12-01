export interface PetCatalogItem {
  id: string;
  defaultName: string;
  title: string;
  description: string;
}

export const PET_CATALOG: PetCatalogItem[] = [
  {
    id: 'cat',
    defaultName: 'Mochi',
    title: 'Mochi the Cat',
    description: 'Cozy kitty with headphones & sparkles'
  },
  {
    id: 'capybara',
    defaultName: 'Yuzu',
    title: 'Yuzu the Capybara',
    description: 'Chill capybara balancing a yuzu orange'
  },
  {
    id: 'axolotl',
    defaultName: 'Pip',
    title: 'Pip the Axolotl',
    description: 'Cheerful axolotl with a focus headband'
  },
  {
    id: 'boba',
    defaultName: 'Boba',
    title: 'Boba Buddy',
    description: 'Sweet milk tea cheering your sprints'
  },
  {
    id: 'dragon',
    defaultName: 'Minty',
    title: 'Minty the Dragon',
    description: 'Studious mint dragon with glasses'
  }
];
