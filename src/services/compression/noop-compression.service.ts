import { ICompressor } from '@/types/compression.types';
import { Readable } from 'stream';


export class NoopCompressor implements ICompressor {
    info() { return { id: 'none', displayName: 'No Compression', description: 'Pass-through' }; }
    compress(readable: Readable) { return readable; }
    decompress(readable: Readable) { return readable; }
}