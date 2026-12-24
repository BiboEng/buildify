import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';

import { ApiError } from '@/domain/errors';
import type { PickedImage } from '@/domain/types';

/** Enough for a sharp full-width card, and small enough to load on a slow connection. */
const MAX_SIDE = 1200;

/**
 * Opens the photo library and returns a smaller JPEG copy, or null if nothing was chosen. Saving a
 * copy also drops the location and camera details that phones store inside photos.
 */
export async function pickImage(): Promise<PickedImage | null> {
  const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'] });
  const asset = result.canceled ? undefined : result.assets[0];
  if (!asset) return null;

  try {
    const longest = Math.max(asset.width, asset.height);
    const scale = longest > MAX_SIDE ? MAX_SIDE / longest : 1;
    const image = await ImageManipulator.manipulate(asset.uri)
      .resize({ width: Math.round(asset.width * scale) })
      .renderAsync();
    const saved = await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.75 });
    return { uri: saved.uri };
  } catch (cause) {
    throw new ApiError('image_rejected', { cause });
  }
}
