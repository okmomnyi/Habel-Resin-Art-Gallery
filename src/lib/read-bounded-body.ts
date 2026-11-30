/** Enforce the limit on the stream itself, even when Content-Length is absent or inaccurate. */
export async function readBoundedBody(body: ReadableStream<Uint8Array>, limit: number, tooLarge: () => Error) {
  const reader = body.getReader();
  const chunks: Uint8Array[] = [];
  let length = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > limit) { await reader.cancel(); throw tooLarge(); }
      chunks.push(value);
    }
  } finally { reader.releaseLock(); }
  return Buffer.concat(chunks, length);
}
