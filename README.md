# chunkaroo

This CLI now includes two feature sets:

1) Finder (existing): print a tree of the current directory with line counts.
2) Chunked uploader/downloader (new): compress locally, chunk, upload to a simple server, generate/consume a manifest, download chunks in parallel, and decompress.

Finder usage (existing):
- finder           -> show both folders and files
- finder -F        -> show only folders
- finder -f        -> show only files

Chunked transfer usage:
- Start server (stores files under ./uploads):
  npm run build && node dist/index.js serve [port]

- Upload a file (gzip -> chunks -> parallel upload -> local manifest file):
  npm run build && node dist/index.js upload <file> [serverBase=http://localhost:8080] [chunkSize=4194304] [concurrency=4]

- Download using manifest URL or local manifest path:
  npm run build && node dist/index.js download <manifestPathOrUrl> <outputFile> [concurrency=4]

High-level architecture implemented:
- Client uploader: streams gzip compression and splits into fixed-size chunks; uploads chunks in parallel; finalizes and saves a manifest.
- Server: accepts chunk uploads, serves chunk and manifest URLs, and stores upload metadata.
- Client downloader: validates hashes, downloads chunks in parallel, reassembles the compressed stream, and decompresses to the final file.

Notes:
- This is a minimal reference implementation using Node's built-in modules (http, zlib, crypto, fs). No external dependencies were added.
- For very large files, you may prefer a truly streaming upload approach; this sample collects chunks in memory before uploading to simplify retry/parallelism.
- Ignores common directories: .git, node_modules, dist.
