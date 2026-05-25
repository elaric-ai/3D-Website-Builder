import { atom } from 'nanostores';

interface UserData {
  id: string;
  email: string;
  user_metadata: {
    full_name?: string;
    avatar_url?: string;
  };
}

export const userStore = atom<UserData | null>(null);

export function setUser(user: UserData | null) {
  console.log('[USER-STORE] Setting user:', user?.id || 'null');
  userStore.set(user);
  console.log('[USER-STORE] User set, current value:', userStore.get()?.id || 'null');
}

export function getUser() {
  return userStore.get();
}
