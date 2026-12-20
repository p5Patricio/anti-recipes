import * as ImagePicker from 'expo-image-picker';
import { Directory, File, Paths } from 'expo-file-system';
import { newId } from '@anti-recipes/shared';

/**
 * Opens the device photo library, copies the selected image into
 * `<documentDirectory>/images/<uuid>.<ext>`, and returns its persistent URI.
 * Returns `null` when the user cancels or no asset URI is returned.
 */
export async function pickAndStoreImage(): Promise<string | null> {
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsEditing: false,
    quality: 0.85,
  });

  if (result.canceled || !result.assets || result.assets.length === 0) {
    return null;
  }

  const pickedUri = result.assets[0]?.uri;
  if (!pickedUri) {
    return null;
  }

  const imagesDir = new Directory(Paths.document, 'images');
  if (!imagesDir.exists) {
    imagesDir.create({ intermediates: true, idempotent: true });
  }

  const source = new File(pickedUri);
  const ext = source.extension && source.extension.length > 0 ? source.extension : '.jpg';
  const destination = new File(imagesDir, `${newId()}${ext}`);
  source.copy(destination);
  return destination.uri;
}
