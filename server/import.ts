import { promisify } from "node:util";
import { inflateRaw, unzip } from "node:zlib";
import { InputError, parseScores } from "./charts.ts";
export { readScore } from "./charts.ts";
const maxExpanded = 32 * 1024 * 1024;
const inflate = promisify(inflateRaw),
  unpack = promisify(unzip);
function decodeJson(data: Buffer) {
  const bytes =
    data[0] === 255 && data[1] === 254
      ? data.toString("utf16le")
      : data.toString("utf8");
  return JSON.parse(bytes.replace(/^\uFEFF/, "").trim()) as unknown;
}
async function decode(data: Buffer) {
  if (!data.length) throw new InputError("文件为空，请重新选择。");
  try {
    return decodeJson(data);
  } catch {}
  for (const method of [unpack, inflate]) {
    try {
      return decodeJson(await method(data, { maxOutputLength: maxExpanded }));
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ERR_BUFFER_TOO_LARGE")
        throw new InputError("解压后的文件超过 32 MB。");
    }
  }
  throw new InputError(
    "无法读取文件。请使用未加密的 AstroDX cache、JSON 或 gzip / Deflate 文件。",
  );
}
export async function parseImport(data: Buffer) {
  return parseScores(await decode(data));
}
