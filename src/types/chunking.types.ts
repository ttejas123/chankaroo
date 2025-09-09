import { Readable } from 'stream';

export type Chunk = {
    index: number;
    buffer: Buffer;
    size: number;
};

export interface IChunkerOptions {
    chunkSize?: number; // bytes
}

export interface IChunker {
    info(): { id: string; description?: string };
// Accepts a readable stream and returns an async iterable of Chunk objects.
    chunk(readable: Readable, opts?: IChunkerOptions): AsyncIterable<Chunk>;
}