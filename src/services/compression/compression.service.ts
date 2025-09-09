import { ICompressor, CompressorInfo } from '@/types/compression.types';
import {GzipCompressor} from "@services/compression/gzip-compression.service";
import {NoopCompressor} from "@services/compression/noop-compression.service";

const registry = new Map<string, ICompressor>();


export function registerCompressor(id: string, impl: ICompressor) {
    if (registry.has(id)) throw new Error(`Compressor ${id} already registered`);
    registry.set(id, impl);
}

export function getCompressor(id: string): ICompressor {
    const impl = registry.get(id);
    if (!impl) throw new Error(`Compressor ${id} not registered`);
    return impl;
}

export function availableCompressors(): CompressorInfo[] {
    const infos: CompressorInfo[] = [];
    for (const [k, impl] of registry.entries()) {
        try { infos.push(impl.info()); } catch { infos.push({ id: k }); }
    }
    return infos;
}

registerCompressor('gzip', new GzipCompressor());
registerCompressor('none', new NoopCompressor());