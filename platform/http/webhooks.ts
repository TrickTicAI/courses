/**
 * Read the exact bytes covered by the provider signature before parsing JSON.
 * The caller supplies the provider's size limit and verifies the signature.
 */
export async function rawWebhookBody(request: Request, limit = 1024 * 1024): Promise<Buffer> {
  const reader = request.body?.getReader();
  const chunks: Uint8Array[] = [];
  let bytes = 0;
  if (reader) {
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        bytes += value.byteLength;
        if (bytes > limit) {
          await reader.cancel();
          throw new RangeError('Webhook body too large');
        }
        chunks.push(value);
      }
    } finally {
      reader.releaseLock();
    }
  }
  return Buffer.concat(chunks, bytes);
}
