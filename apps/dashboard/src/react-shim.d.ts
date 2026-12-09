// Minimal React typings for this offline build. Production uses @types/react.
declare module 'react' {
  export type ReactNode = any;
  export type SetState<T> = (v: T | ((prev: T) => T)) => void;
  export function useState<T>(init: T | (() => T)): [T, SetState<T>];
  export function useMemo<T>(fn: () => T, deps: unknown[]): T;
  export function useEffect(fn: () => void | (() => void), deps?: unknown[]): void;
  export function useCallback<T extends (...a: any[]) => any>(fn: T, deps: unknown[]): T;
  export const Fragment: any;
  export const StrictMode: any;
}
declare module 'react/jsx-runtime' { export const jsx: any; export const jsxs: any; export const Fragment: any; }
declare module 'react-dom/client' { export function createRoot(el: Element): { render(node: any): void }; }
declare namespace JSX { interface IntrinsicElements { [name: string]: any } type Element = any; interface ElementChildrenAttribute { children: {} } }
