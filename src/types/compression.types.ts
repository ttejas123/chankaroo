import { Readable } from 'stream';

export interface CompressorOptions { [k: string]: any }

export interface CompressorInfo {
    id: string; // e.g. "gzip", "zstd", "none"
    displayName?: string;
    description?: string;
}

export interface ICompressor {
    info(): CompressorInfo;
// Given a readable (raw) stream, return a readable compressed stream.
    compress(readable: Readable, opts?: CompressorOptions): Readable;
// Given a readable compressed stream, return a readable decompressed stream.
    decompress(readable: Readable, opts?: CompressorOptions): Readable;
}