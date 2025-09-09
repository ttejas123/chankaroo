import { ICompressor, CompressorOptions } from '@/types/compression.types';
import { createGzip, createGunzip } from 'zlib';
import { Readable, PassThrough } from 'stream';

export class GzipCompressor implements ICompressor {
    info() {
        return {
            id: 'gzip',
            displayName: 'Gzip (zlib)',
            description: 'Streaming gzip via Node zlib'
        };
    }

    compress(readable: Readable, opts?: CompressorOptions): Readable {
        const level = typeof opts?.level === 'number' ? opts.level : undefined;
        const gzip = createGzip(typeof level === 'number' ? { level } : undefined);

        // Return a PassThrough so callers always get a readable steam
        const out = new PassThrough();

        // Forward errors to out so consumers can see them
        const forwardErr = (err: any) => {
            if (err) out.emit('error', err);
        };

        readable.on('error', forwardErr);
        gzip.on('error', forwardErr);

        // Pipe readable -> gzip -> out
        readable.pipe(gzip).pipe(out);

        // When `out` is closed, unpipe to avoid leaks.
        out.on('close', () => {
            try { readable.unpipe(gzip); } catch {}
            try { gzip.unpipe(out); } catch {}
        });

        return out;
    }

    decompress(readable: Readable, opts?: CompressorOptions): Readable {
        const gunzip = createGunzip();
        const out = new PassThrough();

        const forwardErr = (err: any) => {
            if (err) out.emit('error', err);
        };

        readable.on('error', forwardErr);
        gunzip.on('error', forwardErr);

        readable.pipe(gunzip).pipe(out);

        out.on('close', () => {
            try { readable.unpipe(gunzip); } catch {}
            try { gunzip.unpipe(out); } catch {}
        });

        return out;
    }
}
