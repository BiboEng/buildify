import { Asset } from 'expo-asset';

const FILES: Record<string, number> = {
  dana: require('@/assets/demo/dana.jpg'),
  elena: require('@/assets/demo/elena.jpg'),
  greenhouse: require('@/assets/demo/greenhouse.jpg'),
  ines: require('@/assets/demo/ines.jpg'),
  jonas: require('@/assets/demo/jonas.jpg'),
  kit: require('@/assets/demo/kit.jpg'),
  maya: require('@/assets/demo/maya.jpg'),
  nora: require('@/assets/demo/nora.jpg'),
  omar: require('@/assets/demo/omar.jpg'),
  'one-hand-jacket': require('@/assets/demo/one-hand-jacket.jpg'),
  'one-screen': require('@/assets/demo/one-screen.jpg'),
  pedalboard: require('@/assets/demo/pedalboard.jpg'),
  'pocket-synth': require('@/assets/demo/pocket-synth.jpg'),
  robin: require('@/assets/demo/robin.jpg'),
  'rover-arm': require('@/assets/demo/rover-arm.jpg'),
  tess: require('@/assets/demo/tess.jpg'),
  theo: require('@/assets/demo/theo.jpg'),
  'tool-library': require('@/assets/demo/tool-library.jpg'),
  walt: require('@/assets/demo/walt.jpg'),
  'winter-light': require('@/assets/demo/winter-light.jpg'),
};

/** A picture for each sample person and project that has one. Credits are next to the files. */
export function sampleImages(): Record<string, string> {
  return Object.fromEntries(
    Object.entries(FILES).map(([id, file]) => [id, Asset.fromModule(file).uri]),
  );
}
