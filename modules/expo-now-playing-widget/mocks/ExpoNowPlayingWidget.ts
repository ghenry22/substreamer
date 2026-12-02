// Jest native-module mock, loaded by jest-expo for `requireNativeModule(...)` (its `mocks/`
// lookup). Returns the same values as the wrapper's no-native fallback.

export const setState = (_json: string | null) => {};
export const setLabels = (_json: string) => {};
export const hasWidgets = (): boolean => false;
export const addListener = () => ({ remove: () => {} });
