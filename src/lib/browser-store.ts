const localChanges = new EventTarget();

export function subscribeToStorage(listener: () => void) {
  localChanges.addEventListener("change", listener);
  window.addEventListener("storage", listener);
  return () => {
    localChanges.removeEventListener("change", listener);
    window.removeEventListener("storage", listener);
  };
}

export function readStorage(key: string) {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function writeStorage(key: string, value: string) {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    return false;
  }
  localChanges.dispatchEvent(new Event("change"));
  return true;
}
