/**
 * Browser storage that holds a user's data. Keys are per user and are removed on sign-out.
 * Preferences such as the theme and the chat button position are not listed here and survive.
 */
export const CHAT_STORAGE_KEY = "telegram-bot-messages";
export const NOTIFICATIONS_STORAGE_KEY = "careerflow.notifications";

const userDataKeys = [CHAT_STORAGE_KEY, NOTIFICATIONS_STORAGE_KEY];
let signedOut = false;

export function userStorageKey(key: string, user: string) {
  return `${key}:${user}`;
}

export function readUserData(key: string, user: string): unknown {
  try {
    const value = window.localStorage.getItem(userStorageKey(key, user));
    return value ? JSON.parse(value) : null;
  } catch {
    return null;
  }
}

export function writeUserData(key: string, user: string, value: unknown) {
  // Components still mounted during the sign-out redirect must not write the data back
  if (signedOut) return;
  try {
    window.localStorage.setItem(userStorageKey(key, user), JSON.stringify(value));
  } catch {
    // Storage can be unavailable or full
  }
}

function removeWhere(matches: (storedKey: string) => boolean) {
  try {
    for (const storedKey of Object.keys(window.localStorage)) {
      if (matches(storedKey)) window.localStorage.removeItem(storedKey);
    }
  } catch {
    // Storage can be unavailable
  }
}

/** Entries written before keys were per user. Their owner is unknown, so they are dropped. */
export function removeUnscopedUserData() {
  removeWhere((storedKey) => userDataKeys.includes(storedKey));
}

export function clearUserData() {
  signedOut = true;
  removeWhere((storedKey) => userDataKeys.some((key) => storedKey === key || storedKey.startsWith(`${key}:`)));
}
