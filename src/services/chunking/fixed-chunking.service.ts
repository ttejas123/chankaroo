import { IChunker, IChunkerOptions, Chunk } from '@/types/chunking.types';
import { Readable } from 'stream';


export class FixedChunker implements IChunker {
    info() { return { id: 'fixed', description: 'Fixed-size byte chunker' }; }


    async *chunk(readable: Readable, opts?: IChunkerOptions): AsyncIterable<Chunk> {
        const chunkSize = (opts && opts.chunkSize) || 4 * 1024 * 1024;
        let buffer = Buffer.alloc(0);
        let index = 0;


        for await (const data of readable) {
            buffer = Buffer.concat([buffer, Buffer.from(data)]);
            while (buffer.length >= chunkSize) {
                const piece = buffer.slice(0, chunkSize);
                buffer = buffer.slice(chunkSize);
                yield { index: index++, buffer: piece, size: piece.length };
            }
        }
// last small chunk
        if (buffer.length > 0) {
            yield { index: index++, buffer, size: buffer.length };
        }
    }
}