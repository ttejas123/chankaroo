export type ManifestChunk = {
    index: number;
    size: number;
    url: string;    // can be http(s) or a local file path
    sha256?: string;
};

export type Manifest = {
    version: number;
    fileId: string;
    fileName: string;
    uncompressedSize?: number;
    compressedSize?: number;
    codec?: string;            // 'gzip', 'zstd', etc.
    codecOptions?: any;
    chunkSize: number;
    totalChunks: number;
    chunks: ManifestChunk[];
    createdAt?: string;
    signature?: any;
};