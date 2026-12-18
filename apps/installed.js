// Apps downloaded from the App Store. They are not part of the system; installing one adds it to the Home Screen.
import { load, save } from '../ui.js';

const installed = new Set(load('installedApps', []));
export const isInstalled = name => installed.has(name);
export const installedApps = () => [...installed];
export function install(name) { installed.add(name); save('installedApps', [...installed]); }
