// Asset URLs relative to this folder, whatever base URL the host page uses.
export const asset = p => new URL(p, import.meta.url).href;
