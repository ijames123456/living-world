// The project has no `@types/node`; this declares only what `worldLogPlugin.ts` uses.
declare module 'node:fs/promises' {
  export function mkdir(path: string, options: { recursive: boolean }): Promise<unknown>
  export function appendFile(path: string, data: string): Promise<void>
  export function stat(path: string): Promise<{ size: number; mtimeMs: number }>
  export function readdir(path: string): Promise<string[]>
  export function unlink(path: string): Promise<void>
}
