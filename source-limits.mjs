// Resource policy only. Changing limits does NOT change measurement version,
// 1 second observation definition, ID, spectral domain, or raw bytes.
export const MAX_SOURCE_SECONDS=360;
export const MAX_SOURCE_BYTES=100*1024*1024;
export const MAX_PROJECT_AUDIO_BYTES=300*1024*1024;
export const MAX_PROJECT_METADATA_BYTES=20*1024*1024;
export const MAX_PROJECT_FRAGMENTS=360;
export const MAX_PROJECT_ASSETS=360;
export const MAX_BLOB_SPAN_BYTES=16*1024*1024;
