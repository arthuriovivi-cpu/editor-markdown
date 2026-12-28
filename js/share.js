// Tautan berbagi: dokumen dipadatkan ke dalam hash URL.

const VERSION = "d1.";
export const MAX_TEXT = 400_000; // huruf
// Jauh di atas hasil padatan teks sepanjang batas; yang lebih panjang pasti bukan milik kita.
const MAX_HASH = 2_000_000;
const CHUNK = 0x8000;

function toBase64Url(bytes) {
  let binary = "";
  for (let i = 0; i < bytes.length; i += CHUNK) {
    binary += String.fromCharCode(...bytes.subarray(i, i + CHUNK));
  }
  return btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
}

function fromBase64Url(value) {
  const binary = atob(value.replaceAll("-", "+").replaceAll("_", "/"));
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}

const through = (bytes, transform) => new Blob([bytes]).stream().pipeThrough(transform);

export async function packLink(text) {
  const stream = through(new TextEncoder().encode(text), new CompressionStream("deflate-raw"));
  const packed = await new Response(stream).arrayBuffer();
  return VERSION + toBase64Url(new Uint8Array(packed));
}

// Berhenti begitu lewat batas, supaya "bom" padatan tidak menghabiskan memori.
async function readLimited(stream) {
  const reader = stream.getReader();
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let text = "";
  while (true) {
    const { done, value } = await reader.read();
    text += done ? decoder.decode() : decoder.decode(value, { stream: true });
    if (text.length > MAX_TEXT) {
      await reader.cancel();
      return null;
    }
    if (done) return text;
  }
}

export async function unpackLink(hash) {
  const value = String(hash ?? "").replace(/^#/, "");
  const body = value.slice(VERSION.length);
  if (!value.startsWith(VERSION) || value.length > MAX_HASH || !/^[\w-]+$/.test(body)) {
    return null;
  }
  try {
    const stream = through(fromBase64Url(body), new DecompressionStream("deflate-raw"));
    return await readLimited(stream);
  } catch {
    return null;
  }
}
