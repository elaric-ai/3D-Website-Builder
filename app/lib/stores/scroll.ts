import { atom } from 'nanostores';

export const scrollStore = atom<boolean>(false);

export function setScrolled(scrolled: boolean) {
  scrollStore.set(scrolled);
}
