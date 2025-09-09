import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import {pipeline} from 'stream/promises';
import {Readable} from 'stream';
import axios from 'axios';

// Optional: use your compressor registry if you created it earlier,
// import { getCompressor } from '@services/compression';
import {getCompressor} from '../compression/compression.service';
import {Manifest} from "@/types/manifest.types"; // adjust to your path/alias

async function downloadChunkToFile(url: string, destPath: string, maxRetries = 3): Promise<void> {
    // If a local file path (no protocol), copy
    if (!/^https?:\/\//i.test(url)) {
        // maybe manifest used file:/// or absolute path
        const localPath = url.replace(/^file:\/\//, '');
        await fs.promises.copyFile(localPath, destPath);
        return;
    }

    for (let attempt = 1; attempt <= maxRetries; attempt++) {
        try {
            await fs.promises.mkdir(destPath, { recursive: true });
            const resp = await axios.get(url, { responseType: 'stream', timeout: 30000 });
            const writer = fs.createWriteStream(destPath);
            // pipe stream and wait
            await pipeline(resp.data as Readable, writer);
            return;
        } catch (err) {
            if (attempt === maxRetries) throw err;
            // small backoff
            await new Promise((r) => setTimeout(r, 200 * attempt));
        }
    }
}

async function sha256OfFile(filePath: string): Promise<string> {
    return new Promise((resolve, reject) => {
        const hash = crypto.createHash('sha256');
        const stream = fs.createReadStream(filePath);
        stream.on('error', reject);
        stream.on('data', (b) => hash.update(b));
        stream.on('end', () => resolve(hash.digest('hex')));
    });
}

/**
 * Download all chunks (parallel) into temp dir, verify hashes, and return ordered local chunk paths.
 */
async function fetchAndVerifyChunks(manifest: Manifest, tempDir: string, concurrency = 6) {
    await fs.promises.mkdir(tempDir, { recursive: true });
    const chunks = manifest.chunks.slice().sort((a, b) => a.index - b.index);

    // simple promise pool
    let idx = 0;
    const results: string[] = new Array(chunks.length);

    async function worker() {
        while (true) {
            const i = idx++;
            if (i >= chunks.length) break;
            const c = chunks[i];
            const dest = path.join(tempDir, `${manifest.fileId}.${c.index}.chunk`);
            // skip if exists and matches sha256
            let needDownload = true;
            if (fs.existsSync(dest) && c.sha256) {
                try {
                    const existingHash = await sha256OfFile(dest);
                    if (existingHash === c.sha256) {
                        needDownload = false;
                    }
                } catch {
                    needDownload = true;
                }
            }

            if (needDownload) {
                console.log(`downloading chunk ${c.index} -> ${dest}`);
                await downloadChunkToFile(c.url, dest);
            } else {
                console.log(`chunk ${c.index} already present and verified.`);
            }

            // verify if sha256 provided
            if (c.sha256) {
                const actual = await sha256OfFile(dest);
                if (actual !== c.sha256) {
                    throw new Error(`SHA mismatch for chunk ${c.index}: expected ${c.sha256} got ${actual}`);
                }
            }
            results[i] = dest;
        }
    }

    const workers: Promise<void>[] = [];
    for (let i = 0; i < concurrency; i++) workers.push(worker());
    await Promise.all(workers);
    return results;
}

/**
 * Create a Readable stream that sequentially reads the chunk files in order.
 * This avoids concatenating into a big file on the disk.
 */
function createSequentialStream(chunkPaths: string[]): Readable {
    // async generator that yields chunk buffers sequentially
    async function* gen() {
        for (const p of chunkPaths) {
            const stream = fs.createReadStream(p);
            for await (const b of stream) {
                yield b as Buffer;
            }
        }
    }
    return Readable.from(gen());
}

/**
 * Decompress the combined compressed stream using compressor registry if available,
 * otherwise fallback to gzip (zlib).
 */
function createDecompressorStream(codec?: string, codecOptions?: any) {
    if (codec) {
        try {
             // your registry should throw if missing
            // compressor.decompress expects a readable and returns a readable — we'll create a pass-through later,
            // but here we return a function that accepts a readable and returns decompressed readable
            return getCompressor(codec);
        } catch (e) {
            console.warn(`Compressor ${codec} not found, falling back to gzip: ${String(e)}`);
        }
    }
    // fallback: gzip
    const zlib = require('zlib');
    return {
        // minimal adapter with decompress(readable) -> Readable
        info: () => ({ id: 'gzip' }),
        decompress: (readable: Readable) => {
            const gunzip = zlib.createGunzip();
            return readable.pipe(gunzip);
        }
    };
}

/**
 * Main: given a path to manifest JSON, produce a final output file (decompressed).
 * - manifestPath: path or url to a manifest JSON file (local fs path assumed here)
 * - outPath: path to decompressed final output file
 * - opts.tempDir: temp dir to store chunk files
 * - opts.concurrency: downloads concurrency
 */
export async function restoreFromManifestFile(manifestPath: string, outPath: string, opts?: {
    tempDir?: string;
    concurrency?: number;
}) {
    const tempDir = opts?.tempDir || path.join(process.cwd(), '.chunkaroo_tmp');
    const concurrency = opts?.concurrency ?? 6;

    // 1) load manifest
    const manifestJson = await fs.promises.readFile(manifestPath, 'utf-8');
    const manifest = JSON.parse(manifestJson) as Manifest;

    // 2) fetch chunks into temp dir and verify hashes
    console.log('fetching chunks...', tempDir);
    const chunkPaths = await fetchAndVerifyChunks(manifest, tempDir, concurrency);

    // 3) create a sequential stream of compressed data from chunk files
    console.log('creating concatenated compressed stream...');
    const compressedStream = createSequentialStream(chunkPaths);

    // 4) pick a decompressor
    const compressorAdapter = createDecompressorStream(manifest.codec, manifest.codecOptions);

    // 5) get decompressed readable
    const decompressedReadable = compressorAdapter.decompress(compressedStream);

    // 6) pipe to an output file
    console.log('decompressing to', outPath);
    // await fs.promises.mkdir(outPath, { recursive: true });
    const writer = fs.createWriteStream(path.join(outPath, manifest.fileName));
    await pipeline(decompressedReadable, writer);

    console.log('restore complete ->', outPath);

    // NOTE: keep tempDir or remove?
    // Optionally cleanup tempDir (commented out by default)
    // await fs.promises.rm(tempDir, { recursive: true, force: true });
    return { outPath, tempDir, manifest };
}
