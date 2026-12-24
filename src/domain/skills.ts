/**
 * Every skill belongs to one area, and every area has one tool on the shadow board.
 *
 * The database keeps the same list in `public.skills`. A database test compares the two,
 * so a skill added here also needs a migration.
 */

export const TOOL_IDS = [
  'keyboard',
  'loupe',
  'iron',
  'multimeter',
  'caliper',
  'wrench',
  'pencil',
  'marker',
  'megaphone',
  'clamp',
  'camera',
  'fork',
] as const;

export type ToolId = (typeof TOOL_IDS)[number];

export interface SkillArea {
  id: string;
  label: string;
  tool: ToolId;
  /** Read out by screen readers when the tool is drawn. */
  toolName: string;
}

export const SKILL_AREAS = [
  { id: 'software', label: 'Software', tool: 'keyboard', toolName: 'Keyboard' },
  { id: 'data', label: 'Data and research', tool: 'loupe', toolName: 'Magnifier' },
  { id: 'electronics', label: 'Electronics', tool: 'iron', toolName: 'Soldering iron' },
  { id: 'embedded', label: 'Robotics and firmware', tool: 'multimeter', toolName: 'Multimeter' },
  { id: 'mechanical', label: 'Mechanical', tool: 'caliper', toolName: 'Caliper' },
  { id: 'fabrication', label: 'Making', tool: 'wrench', toolName: 'Wrench' },
  { id: 'design', label: 'Design', tool: 'pencil', toolName: 'Pencil' },
  { id: 'writing', label: 'Writing', tool: 'marker', toolName: 'Marker' },
  { id: 'marketing', label: 'Marketing', tool: 'megaphone', toolName: 'Megaphone' },
  { id: 'planning', label: 'Planning and money', tool: 'clamp', toolName: 'Clamp' },
  { id: 'media', label: 'Photo and video', tool: 'camera', toolName: 'Camera' },
  { id: 'audio', label: 'Sound', tool: 'fork', toolName: 'Tuning fork' },
] as const satisfies readonly SkillArea[];

export type SkillAreaId = (typeof SKILL_AREAS)[number]['id'];

export const SKILLS = [
  { id: 'web', label: 'Web', area: 'software' },
  { id: 'mobile', label: 'Mobile apps', area: 'software' },
  { id: 'backend', label: 'Backend', area: 'software' },
  { id: 'game-dev', label: 'Game dev', area: 'software' },
  { id: 'data-analysis', label: 'Data analysis', area: 'data' },
  { id: 'machine-learning', label: 'Machine learning', area: 'data' },
  { id: 'user-research', label: 'User research', area: 'data' },
  { id: 'circuit-design', label: 'Circuit design', area: 'electronics' },
  { id: 'pcb-design', label: 'PCB design', area: 'electronics' },
  { id: 'soldering', label: 'Soldering', area: 'electronics' },
  { id: 'firmware', label: 'Firmware', area: 'embedded' },
  { id: 'robotics', label: 'Robotics', area: 'embedded' },
  { id: 'sensors', label: 'Sensors', area: 'embedded' },
  { id: 'cad', label: 'CAD', area: 'mechanical' },
  { id: 'mechanical-design', label: 'Mechanical design', area: 'mechanical' },
  { id: '3d-printing', label: '3D printing', area: 'mechanical' },
  { id: 'machining', label: 'Machining', area: 'fabrication' },
  { id: 'welding', label: 'Welding', area: 'fabrication' },
  { id: 'woodworking', label: 'Woodworking', area: 'fabrication' },
  { id: 'sewing', label: 'Sewing', area: 'fabrication' },
  { id: 'ui-design', label: 'UI design', area: 'design' },
  { id: 'graphic-design', label: 'Graphic design', area: 'design' },
  { id: 'product-design', label: 'Product design', area: 'design' },
  { id: 'illustration', label: 'Illustration', area: 'design' },
  { id: 'copywriting', label: 'Copywriting', area: 'writing' },
  { id: 'technical-writing', label: 'Technical writing', area: 'writing' },
  { id: 'translation', label: 'Translation', area: 'writing' },
  { id: 'marketing', label: 'Marketing', area: 'marketing' },
  { id: 'social-media', label: 'Social media', area: 'marketing' },
  { id: 'events', label: 'Events', area: 'marketing' },
  { id: 'project-management', label: 'Project management', area: 'planning' },
  { id: 'fundraising', label: 'Fundraising', area: 'planning' },
  { id: 'accounting', label: 'Accounting', area: 'planning' },
  { id: 'photography', label: 'Photography', area: 'media' },
  { id: 'video-editing', label: 'Video editing', area: 'media' },
  { id: 'music', label: 'Music', area: 'audio' },
  { id: 'sound-design', label: 'Sound design', area: 'audio' },
] as const satisfies readonly { id: string; label: string; area: SkillAreaId }[];

export type SkillId = (typeof SKILLS)[number]['id'];

export const INTERESTS = [
  { id: 'accessibility', label: 'Accessibility' },
  { id: 'art', label: 'Art' },
  { id: 'books', label: 'Books' },
  { id: 'climate', label: 'Climate' },
  { id: 'cycling', label: 'Cycling' },
  { id: 'drones', label: 'Drones' },
  { id: 'education', label: 'Education' },
  { id: 'fashion', label: 'Fashion' },
  { id: 'film', label: 'Film' },
  { id: 'food', label: 'Food' },
  { id: 'games', label: 'Games' },
  { id: 'gardening', label: 'Gardening' },
  { id: 'health', label: 'Health' },
  { id: 'home-automation', label: 'Home automation' },
  { id: 'local-community', label: 'Local community' },
  { id: 'music-making', label: 'Making music' },
  { id: 'open-source', label: 'Open source' },
  { id: 'outdoors', label: 'Outdoors' },
  { id: 'repair', label: 'Repair' },
  { id: 'retro-tech', label: 'Retro tech' },
  { id: 'robots', label: 'Robots' },
  { id: 'space', label: 'Space' },
  { id: 'sport', label: 'Sport' },
  { id: 'transport', label: 'Transport' },
] as const;

export type InterestId = (typeof INTERESTS)[number]['id'];

type SkillRecord = (typeof SKILLS)[number];
type AreaRecord = (typeof SKILL_AREAS)[number];

const skillsById = new Map<string, SkillRecord>(SKILLS.map((skill) => [skill.id, skill]));
const areasById = new Map<string, AreaRecord>(SKILL_AREAS.map((area) => [area.id, area]));
const interestsById = new Map<string, (typeof INTERESTS)[number]>(
  INTERESTS.map((interest) => [interest.id, interest]),
);

export function isSkillId(value: string): value is SkillId {
  return skillsById.has(value);
}

export function isInterestId(value: string): value is InterestId {
  return interestsById.has(value);
}

export function skillLabel(id: SkillId): string {
  return skillsById.get(id)?.label ?? id;
}

export function interestLabel(id: InterestId): string {
  return interestsById.get(id)?.label ?? id;
}

export function skillArea(id: SkillId): SkillArea & { id: SkillAreaId } {
  const area = areasById.get(skillsById.get(id)?.area ?? '');
  if (!area) throw new Error(`Unknown skill: ${id}`);
  return area;
}

export function skillsInArea(area: SkillAreaId): SkillId[] {
  return SKILLS.filter((skill) => skill.area === area).map((skill) => skill.id);
}
