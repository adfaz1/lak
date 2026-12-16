// Free apps the rendered theme is built around (ThemeMeta.apps), for code that sits outside the theme kit
// (e.g. the try-on button). No imports from the kit, so the app runtimes can read it without a cycle.
import { createContext, useContext } from 'react';
import type { ThemeApp } from './contract';

export const ThemeAppsCtx = createContext<readonly ThemeApp[]>([]);
export const useThemeApps = () => useContext(ThemeAppsCtx);
