import { Platform } from 'react-native';

import { createDemoApi, type DemoApi } from './create-demo-api';
import { sampleImages } from './sample-images';

const LATENCY_MS = 180;

export function createAppDemo(): DemoApi {
  const demo = createDemoApi({ latencyMs: LATENCY_MS, images: sampleImages() });
  // Lets the browser tests log in quickly and reach error, loading and offline states.
  if (Platform.OS === 'web') Object.assign(globalThis, { __buildifyDemo: demo });
  return demo;
}
