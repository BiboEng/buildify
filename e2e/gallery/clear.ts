import { rmSync } from 'node:fs';

/** A screen that was renamed or removed must not leave its old picture behind. */
export default function clear() {
  if (!process.env.SCREENS_KEEP) rmSync('.screens/gallery', { recursive: true, force: true });
}
