export const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

export const el = <K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<HTMLElementTagNameMap[K]> = {}, ...children: (Node | string)[]) => {
  const node = document.createElement(tag);
  Object.assign(node, props);
  node.append(...children);
  return node;
};

export function load<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return fallback && typeof fallback === "object" && !Array.isArray(fallback) ? { ...fallback, ...parsed } : parsed;
  } catch {
    return fallback;
  }
}

export const save = (key: string, value: unknown) => localStorage.setItem(key, JSON.stringify(value));

/** A drop-down list. */
export function selectEl(label: string, options: [value: string, text: string][], now: string): HTMLSelectElement {
  const s = document.createElement("select");
  s.ariaLabel = label;
  s.replaceChildren(...options.map(([value, text]) => new Option(text, value, false, value === now)));
  return s;
}
