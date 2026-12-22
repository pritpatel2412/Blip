export interface CompanionInfo {
  id: string;
  name: string;
  title: string;
  description: string;
  accent: string;
}

export const COMPANIONS: CompanionInfo[] = [
  {
    id: 'cat',
    name: 'Mochi',
    title: 'Mochi the Cat',
    description: 'Cozy kitty with headphones & sparkles',
    accent: '#a855f7'
  },
  {
    id: 'capybara',
    name: 'Yuzu',
    title: 'Yuzu the Capybara',
    description: 'Chill capybara balancing a yuzu orange',
    accent: '#fb923c'
  },
  {
    id: 'axolotl',
    name: 'Pip',
    title: 'Pip the Axolotl',
    description: 'Cheerful axolotl with a focus headband',
    accent: '#f472b6'
  },
  {
    id: 'boba',
    name: 'Boba',
    title: 'Boba Buddy',
    description: 'Sweet milk tea cheering your sprints',
    accent: '#f59e0b'
  },
  {
    id: 'dragon',
    name: 'Minty',
    title: 'Minty the Dragon',
    description: 'Studious mint dragon with glasses',
    accent: '#34d399'
  },
  {
    id: 'eyeball',
    name: 'Blinky',
    title: 'Blinky the Angel Eye',
    description: 'Winged angel eye cheering with sparkles',
    accent: '#c084fc'
  },
  {
    id: 'raccoon',
    name: 'Bandit',
    title: 'Bandit the Raccoon',
    description: 'Trash-lid raccoon guarding your gold star',
    accent: '#94a3b8'
  },
  {
    id: 'tardigrade',
    name: 'Cosmo',
    title: 'Cosmo the Space Bear',
    description: 'Astro tardigrade exploring deep focus',
    accent: '#818cf8'
  },
  {
    id: 'mushroom',
    name: 'Spore',
    title: 'Spore the Glowshroom',
    description: 'Neon mushroom grooving through sprints',
    accent: '#22d3ee'
  },
  {
    id: 'pickle',
    name: 'Sir Pickle',
    title: 'Sir Pickle the Knight',
    description: 'Armored pickle knight defending focus',
    accent: '#4ade80'
  }
];

export const POSE_LABELS: Array<{ id: string; label: string; caption: string }> = [
  { id: 'idle', label: 'Idle', caption: 'Resting on taskbar' },
  { id: 'focused', label: 'Focused', caption: 'In deep coding / work' },
  { id: 'celebrate', label: 'Celebrate', caption: 'Sprint finished or headpat' },
  { id: 'thinking', label: 'Thinking', caption: 'Analyzing active context' },
  { id: 'distracted', label: 'Distracted', caption: 'Drifted off active goal' },
  { id: 'sleepy', label: 'Sleepy', caption: 'Late night or slowing down' }
];

export const APP_VERSION = '1.0.9';
export const INSTALLER_FILENAME = `Blip-Setup-${APP_VERSION}.exe`;
export const PORTABLE_FILENAME = `Blip-Portable-${APP_VERSION}.exe`;
export const RELEASES_LATEST_URL = 'https://github.com/pritpatel2412/Blip/releases/latest';
export const DIRECT_INSTALLER_URL =
  `https://github.com/pritpatel2412/Blip/releases/latest/download/${INSTALLER_FILENAME}`;
export const DIRECT_PORTABLE_URL =
  `https://github.com/pritpatel2412/Blip/releases/latest/download/${PORTABLE_FILENAME}`;
export const GITHUB_REPO_URL = 'https://github.com/pritpatel2412/Blip';
