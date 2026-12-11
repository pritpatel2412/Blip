import { ActivityCategory } from '../types';

export type GoalTemplateId = 'coding' | 'writing' | 'studying' | 'design';

export interface GoalTemplateDefinition {
  id: GoalTemplateId;
  categories: ActivityCategory[];
  apps: string[];
}

export const GOAL_TEMPLATES: readonly GoalTemplateDefinition[] = [
  {
    id: 'coding',
    categories: ['coding'],
    apps: ['code', 'cursor', 'windowsterminal', 'powershell', 'github']
  },
  {
    id: 'writing',
    categories: ['writing'],
    apps: ['winword', 'obsidian', 'notion', 'docs']
  },
  {
    id: 'studying',
    categories: ['learning', 'writing'],
    apps: ['anki', 'obsidian', 'pdf', 'khan']
  },
  {
    id: 'design',
    categories: ['coding', 'writing'],
    apps: ['figma', 'blender', 'photoshop', 'illustrator', 'canva', 'framer']
  }
];

export function getGoalTemplateById(id: GoalTemplateId): GoalTemplateDefinition | undefined {
  return GOAL_TEMPLATES.find((t) => t.id === id);
}
