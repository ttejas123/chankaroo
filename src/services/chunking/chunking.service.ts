import { IChunker } from '@/types/chunking.types';
import {FixedChunker} from "@services/chunking/fixed-chunking.service";
const registry = new Map<string, IChunker>();
export function registerChunker(id: string, impl: IChunker) { if (registry.has(id)) throw new Error(`Chunker ${id} exists`); registry.set(id, impl); }
export function getChunker(id: string) { const c = registry.get(id); if (!c) throw new Error(`Chunker ${id} not found`); return c; }
export function listChunkers() { return Array.from(registry.keys()); }

registerChunker('fixed', new FixedChunker());