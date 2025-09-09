import fs from 'fs';
import path from 'path';
import fsPromises from 'fs/promises';
import {getChunker} from "@services/chunking/chunking.service";
import {getCompressor} from "@services/compression/compression.service";
import { restoreFromManifestFile } from '@/services/downloader/assemble-and-decompress.service';
import * as crypto from "node:crypto";

fs.read

const outBase = path.join(__dirname, '../src/resources/chunk_store_final');
const inputPath = path.join(__dirname, 'resources/input.mp4'); // adjust
const outputPath = path.join(__dirname, 'resources/output');

async function main() {
    // sanity: check a file exists and size
    const stat = await fs.promises.stat(inputPath);
    console.log('source size (bytes):', stat.size);

    const input = fs.createReadStream(inputPath);

    const chunker = getChunker('fixed');
    const compressor = getCompressor('gzip');
    input.on('error', (e) => console.error('input stream error:', e));
    input.on('open', () => console.log('input stream open'));
    input.on('data', (b) => console.log('input produced chunk size:', (b as Buffer).length));
    input.on('end', () => console.log('input ended'));

    const compressed = compressor.compress(input, { level: 6 });

    compressed.on('error', (e: any) => console.error('compressed stream error:', e));
    compressed.on('data', (b:any) => console.log('compressed produced chunk size:', (b as Buffer).length));
    compressed.on('end', () => console.log('compressed ended'));
    compressed.on('close', () => console.log('compressed closed'));

    // consume the compressed stream fully into /dev/null-like sink
    let total = 0;
    compressed.on('data', (b:any) => { total += (b as Buffer).length; });
    compressed.on('end', () => console.log('total compressed bytes read:', total));

    // create output dir
    await fsPromises.mkdir(outBase, { recursive: true });

    // Iterate chunker -> write chunks and compute sha
    const chunkSize = 1024 * 1024; // 1 MiB
    const chunksMeta: Array<{ index: number; size: number; path: string; sha256: string }> = [];
    let compressedSize = 0;

    for await (const chunk of chunker.chunk(compressed, { chunkSize })) {
        const idx = chunk.index;
        const buf = chunk.buffer; // compressed bytes for this chunk (already aggregated)
        const sha = crypto.createHash('sha256').update(buf).digest('hex');
        const chunkPath = path.join(outBase, `filed-example.${idx}.chunk`);
        await fsPromises.writeFile(chunkPath, buf);

        chunksMeta.push({ index: idx, size: buf.length, path: chunkPath, sha256: sha });
        compressedSize += buf.length;
        console.log(`wrote chunk ${idx} size=${buf.length} sha=${sha.slice(0,12)}...`);
    }

    console.log('done. compressedSize:', compressedSize, 'chunks:', chunksMeta.length);

    // Simple manifest (you can extend this with codec info, signature, uploader, etc.)
    const manifest = {
        version: 1,
        fileId: crypto.createHash('sha256').update(String(Date.now()) + inputPath).digest('hex'),
        fileName: path.basename(inputPath),
        uncompressedSize: stat.size,
        compressedSize,
        codec: 'gzip',
        chunkSize,
        totalChunks: chunksMeta.length,
        chunks: chunksMeta.map(c => ({ index: c.index, size: c.size, url: c.path, sha256: c.sha256 })),
        createdAt: new Date().toISOString()
    };

    const mfPath = path.join(outBase, 'manifest.json');
    await fsPromises.writeFile(mfPath, JSON.stringify(manifest, null, 2));
    console.log('manifest written to', mfPath);
    console.log('manifest summary:', { fileId: manifest.fileId, totalChunks: manifest.totalChunks, compressedSize: manifest.compressedSize });
}

(async ()=> {
    await main()
    await restoreFromManifestFile(path.join(outBase, 'manifest.json'), outputPath, {
        tempDir: './.chunkaroo_tmp',
        concurrency: 4
    })
})()

