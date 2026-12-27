/* eslint-disable @typescript-eslint/no-explicit-any */
/* eslint-disable @typescript-eslint/no-unused-vars */
// This file keeps lightweight browser type shims for dependencies whose local
// types are intentionally simplified. The app now runs through Vite with local
// node_modules, so prefer package-provided types for new imports.

declare namespace JSX {
    interface IntrinsicElements {
        [elemName: string]: any;
    }
}

declare module 'react' {
    // Default export
    const React: any;
    export default React;

    // Named exports - Hooks
    export function useState<S>(initialState: S | (() => S)): [S, (newState: S | ((prevState: S) => S)) => void];
    export function useEffect(effect: () => void | (() => void), deps?: any[]): void;
    export function useLayoutEffect(effect: () => void | (() => void), deps?: any[]): void;
    export function useContext(context: any): any;
    export function useReducer(reducer: any, initialState: any, initializer?: any): any;
    export function useCallback<T extends (...args: any[]) => any>(callback: T, deps: any[]): T;
    export function useMemo<T>(factory: () => T, deps?: any[]): T;
    export function useRef<T>(initialValue: T | null): { current: T };
    export function useImperativeHandle(ref: any, createHandle: () => any, deps?: any[]): void;
    export function useDebugValue(value: any, formatter?: (value: any) => any): void;

    // Named exports - Components/Utilities
    export const Fragment: FC<object>;
    export const StrictMode: FC<object>;
    export const Suspense: any;
    export const memo: any;
    export const forwardRef: any;
    export const lazy: any;
    export function createContext<T = any>(defaultValue: T): any;
    export const version: string;

    // Component Class for Class Components (e.g., ErrorBoundary)
    export class Component<P = {}, S = {}, SS = any> {
        constructor(props: P);
        props: P;
        state: S;
        setState(state: any, callback?: () => void): void;
        forceUpdate(callback?: () => void): void;
        context: any;
        refs: any;
        render(): ReactNode;
        componentDidMount?(): void;
        componentWillUnmount?(): void;
        componentDidCatch?(error: Error, errorInfo: ErrorInfo): void;
        static getDerivedStateFromError?(error: Error): any;
    }

    // Common Types
    export type ReactNode = any;
    // Updated to use 'object' instead of '{}' to satisfy ban-types linting rule
    export type FC<P = object> = (props: P & { children?: ReactNode }) => any;
    export type FunctionComponent<P = object> = FC<P>;
    export type CSSProperties = any;
    export type RefObject<T> = { current: T | null };
    export type MutableRefObject<T> = { current: T };

    // Event Types
    export type ChangeEvent<T = any> = { target: T & { value: string; files: FileList | null; checked: boolean; } } & any;
    export type MouseEvent<T = any> = { preventDefault(): void; stopPropagation(): void; clientX: number; clientY: number } & any;
    export type KeyboardEvent<T = any> = { key: string; preventDefault(): void; } & any;
    export type DragEvent<T = any> = { dataTransfer: any; clientX: number; clientY: number; preventDefault(): void; stopPropagation(): void; } & any;
    export type TouchEvent<T = any> = { touches: any[] } & any;
    export type WheelEvent<T = any> = { deltaY: number; preventDefault(): void; clientX: number; clientY: number } & any;
    export type PointerEvent<T = any> = { pointerId: number; clientX: number; clientY: number; button: number; currentTarget: any; preventDefault(): void; setPointerCapture(id: number): void; releasePointerCapture(id: number): void; } & any;
    export type FormEvent<T = any> = any;

    // Interfaces
    export interface ErrorInfo {
        componentStack: string;
    }
}

declare module 'react-dom/client' {
    export function createRoot(container: Element | DocumentFragment | null): { render(children: any): void; unmount(): void };
}

declare module 'idb' {
    export interface DBSchema {
        [s: string]: {
            key: any;
            value: any;
            indexes?: { [s: string]: any };
        };
    }

    export interface IDBPObjectStore<Schema extends DBSchema = any> {
        put(value: any, key?: any): Promise<any>;
        delete(key: any): Promise<void>;
        clear(): Promise<void>;
        get(key: any): Promise<any>;
        getAll(query?: any, count?: number): Promise<any[]>;
        getAllKeys(query?: any, count?: number): Promise<any[]>;
        openCursor(query?: any, direction?: string): Promise<any>;
    }

    export interface IDBPTransaction<Schema extends DBSchema = any> {
        objectStore(name: string): IDBPObjectStore<Schema>;
        done: Promise<void>;
    }

    export interface IDBPDatabase<Schema extends DBSchema = any> {
        createObjectStore(name: string, options?: { keyPath?: string | string[]; autoIncrement?: boolean }): any;
        deleteObjectStore(name: string): void;
        transaction(storeNames: string | string[], mode?: 'readonly' | 'readwrite'): IDBPTransaction<Schema>;
        getAll(storeName: string, query?: any, count?: number): Promise<any[]>;
        getAllKeys(storeName: string, query?: any, count?: number): Promise<any[]>;
        get(storeName: string, key: any): Promise<any>;
        put(storeName: string, value: any, key?: any): Promise<any>;
        delete(storeName: string, key: any): Promise<void>;
        clear(storeName: string): Promise<void>;
        objectStoreNames: { contains(name: string): boolean };
        close(): void;
    }

    export function openDB<Schema extends DBSchema = any>(
        name: string,
        version?: number,
        options?: {
            upgrade?(db: IDBPDatabase<Schema>, oldVersion: number, newVersion: number | null, transaction: any): void;
            blocked?(): void;
            blocking?(): void;
            terminated?(): void;
        }
    ): Promise<IDBPDatabase<Schema>>;
}

declare module 'konva' {
    const content: any;
    export default content;
    export const Stage: any;
    export const Layer: any;
    export const Rect: any;
    export const Image: any;
    export const Transformer: any;
}

declare module 'pixi.js' {
    export class Application {
        constructor();
        init(options: any): Promise<void>;
        canvas: HTMLCanvasElement;
        stage: Container;
        screen: { width: number; height: number };
        renderer: {
            render(options: any): void;
            extract: {
                base64(target: any): Promise<string>;
            };
        };
        destroy(removeView?: boolean, stageOptions?: any): void;
    }

    export class Container {
        addChild(child: any): any;
        destroy(options?: any): void;
        x: number;
        y: number;
        width: number;
        height: number;
        scale: { x: number; y: number; set(s: number): void };
        position: { set(x: number, y: number): void };
    }

    export class Sprite extends Container {
        constructor(texture: any);
        anchor: { set(x: number, y?: number): void };
        alpha: number;
        tint: number;
        texture: { width: number; height: number };
        toLocal(point: any): Point;
    }

    export class Graphics extends Container {
        clear(): this;
        rect(x: number, y: number, w: number, h: number): this;
        fill(color: number | string | { color: string | number; alpha?: number }): this;
        moveTo(x: number, y: number): this;
        lineTo(x: number, y: number): this;
        stroke(options: any): this;
        circle(x: number, y: number, radius: number): this;
        beginPath(): this;
        closePath(): this;
        arc(cx: number, cy: number, radius: number, startAngle: number, endAngle: number, anticlockwise?: boolean): this;
        quadraticCurveTo(cpX: number, cpY: number, toX: number, toY: number): this;
    }

    export class RenderTexture {
        static create(options: { width: number; height: number }): RenderTexture;
        width: number;
        height: number;
    }

    export class Point {
        constructor(x: number, y: number);
        x: number;
        y: number;
    }

    export const Assets: {
        load(url: string): Promise<any>;
        unload?(url: string): Promise<any>;
    };

    export const BLEND_MODES: any;
    export const filters: any;
    export const SCALE_MODES: any;
}

declare module '@dnd-kit/core' {
    export const DndContext: any;
    export const useDraggable: any;
    export const useDroppable: any;
}

declare module 'framer-motion' {
    export const motion: any;
    const motionDefault: any;
    export default motionDefault;
    export const AnimatePresence: any;
}

declare module 'gsap' {
    const gsap: any;
    export default gsap;
}

declare module 'fflate' {
    export function zip(data: Record<string, Uint8Array>, cb: (err: any, out: Uint8Array) => void): void;
}
