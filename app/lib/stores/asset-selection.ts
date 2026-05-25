/**
 * Asset Selection Store
 * Tracks which assets are selected in the file tree for multi-drag to chat
 */
import { atom } from 'nanostores';

export interface SelectedAsset {
  path: string;   // e.g. /assets/photo.webp
  name: string;   // e.g. photo.webp
  url: string;    // Cloudinary URL
}

export const selectedAssetsStore = atom<SelectedAsset[]>([]);

export function toggleAssetSelection(asset: SelectedAsset) {
  const current = selectedAssetsStore.get();
  const exists = current.find(a => a.path === asset.path);
  if (exists) {
    selectedAssetsStore.set(current.filter(a => a.path !== asset.path));
  } else {
    selectedAssetsStore.set([...current, asset]);
  }
}

export function clearAssetSelection() {
  selectedAssetsStore.set([]);
}

export function isAssetSelected(path: string): boolean {
  return selectedAssetsStore.get().some(a => a.path === path);
}
