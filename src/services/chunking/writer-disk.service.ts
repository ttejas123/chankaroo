import { Chunk } from '@/types/chunking.types';
import fs from 'fs';
import path from 'path';

export async function writeChunksToDisk(baseDir: string, fileId: string, chunks: AsyncIterable<Chunk>) {
    const dir = path.join(baseDir, fileId);
    await fs.promises.mkdir(dir, { recursive: true });
    for await (const c of chunks) {
        const p = path.join(dir, `${c.index}.chunk`);
        await fs.promises.writeFile(p, c.buffer);
    }
}