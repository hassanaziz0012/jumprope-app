const store = new Map();
export const getItemAsync = async (key) => store.get(key) ?? null;
export const setItemAsync = async (key, value) => void store.set(key, value);
export const deleteItemAsync = async (key) => void store.delete(key);
