import { randomUUID } from 'node:crypto';
import { open, realpath } from 'node:fs/promises';
import { basename, relative, isAbsolute } from 'node:path';
import { NestError } from './store.mjs';

export const IMAGE_ID = /^sha256:[a-f0-9]{64}$/u;
const MIME = new Set(['image/png','image/jpeg','image/webp','image/gif']);
const refuse = (code, message) => { throw new NestError(code,message); };
const describe = (value) => typeof value === 'string' ? value.trim().slice(0,500) : '';
function sniff(bytes) {
  if (bytes.subarray(0,8).equals(Buffer.from('89504e470d0a1a0a','hex'))) return 'image/png';
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg';
  if (['GIF89a','GIF87a'].includes(bytes.toString('ascii',0,6))) return 'image/gif';
  if (bytes.toString('ascii',0,4) === 'RIFF' && bytes.toString('ascii',8,12) === 'WEBP') return 'image/webp';
}

export function createMedia({ attachments, getMeme }) {
  const candidates = new Map();
  const ttl = 15 * 60 * 1000;
  const limit = attachments.imageLimits?.maxImageBytes;
  const maxBytes = Number.isSafeInteger(limit) && limit > 0 ? limit : 20 * 1024 * 1024;
  const limitMessage = `DSH 当前单图上限为 ${Math.floor(maxBytes / 1024 / 1024 * 100) / 100} MiB；照片超过此限制。`;
  async function save(bytes, name, kind, description) {
    const mediaType = sniff(bytes);
    if (!mediaType || !MIME.has(mediaType) || !bytes.length) refuse('bad-image','请选择 PNG、JPEG、WebP 或 GIF 图片。');
    if (bytes.length > maxBytes) refuse('bad-image',limitMessage);
    try {
      const ref = await attachments.saveImage({data:bytes,mediaType,name:basename(typeof name === 'string' ? name : '').slice(0,128) || undefined});
      return {ref,kind,description};
    } catch (error) {
      if (attachments.isAttachmentError?.(error)) refuse('bad-image','图片格式、尺寸或大小超出 DSH 支持范围。');
      throw error;
    }
  }
  function describeMedia(request, kind) {
    const description = kind === 'meme' ? describe(request.description) : '';
    if (kind === 'meme' && !description) refuse('bad-image','请给表情包填写描述。');
    return description;
  }
  async function upload(request) {
    const kind = request?.kind === 'meme' ? 'meme' : 'image';
    const description = describeMedia(request,kind);
    const data = request?.data;
    if (typeof data !== 'string' || !data.length) refuse('bad-image','图片为空。');
    if (data.length > Math.ceil(maxBytes/3)*4) refuse('bad-image',limitMessage);
    const bytes = Buffer.from(data,'base64');
    if (bytes.toString('base64') !== data) refuse('bad-image','图片传输格式无效。');
    return save(bytes,request.name,kind,description);
  }
  async function getBytes(media, signal) {
    const stored = await attachments.readImage(media.ref,signal);
    if (!MIME.has(stored.ref.mediaType)) refuse('bad-image','当前小窝不支持显示这种图片。');
    return {mediaType:stored.ref.mediaType,data:Buffer.from(stored.data).toString('base64'),name:stored.ref.name ?? 'image'};
  }
  function selectMeme(id) {
    const entry = candidates.get(id);
    if (!entry || Date.now() >= entry.until) refuse('meme-expired','图库候选已过期，请重新选图。');
    return entry.row;
  }
  async function fromMeme(id,cwd) {
    const row = selectMeme(id);
    const allowed=getMeme()?.roomPacks?.(cwd);
    if(allowed&&!allowed.includes(row.pack))refuse('meme-expired','请从自己的房间重新选图。');
    const pack = getMeme()?.packs()?.find((item) => item.id === row.pack);
    if (!pack) refuse('meme-expired','这个图库已停用，请重新选图。');
    let path, file;
    try {
      const root = await realpath(pack.path);
      path = await realpath(row.path);
      const rel = relative(root,path);
      if (!rel || rel === '..' || rel.startsWith('../') || isAbsolute(rel)) refuse('bad-image','候选图片不在图库内。');
      file = await open(path,'r');
      const info = await file.stat();
      if (!info.isFile()) refuse('bad-image','图库图片已不存在。');
      if (info.size > maxBytes) refuse('bad-image',limitMessage);
      const buffer = Buffer.alloc(info.size + 1);
      const {bytesRead} = await file.read(buffer,0,buffer.length,0);
      return await save(buffer.subarray(0,bytesRead),basename(path),'meme',describe(row.caption) || '图库表情包');
    } catch (error) {
      if (error instanceof NestError) throw error;
      refuse('bad-image','这张图库图片读不到了，请重新选图。');
    } finally { await file?.close(); }
  }
  function search(query,cwd) {
    const service = getMeme();
    if (!service) refuse('meme-unavailable','当前没有加载表情包图库。');
    if (typeof query !== 'string' || query.length > 120) refuse('bad-query','图的关键词最多 120 字。');
    const rows = service.search({cwd,query:query.trim(),tag:query.trim() ? '' : 'happy',limit:8}).memes ?? [];
    return {items:rows.map((row) => {
      while (candidates.size >= 128) candidates.delete(candidates.keys().next().value);
      const id = randomUUID();
      candidates.set(id,{row,until:Date.now()+ttl});
      return {id,description:describe(row.caption) || '图库表情包',pack:String(row.packName || '')};
    })};
  }
  async function fromSession(session, request, signal, sinceSeq) {
    const id = request.attachmentId;
    if (typeof id !== 'string' || !IMAGE_ID.test(id)) refuse('bad-image','请填写本会话里选中的图片附件 ID。');
    // IDs are content hashes, not authorization. Only use an actual visible
    // image block already available in the caller's own conversation.
    function find(content) {
      if (!Array.isArray(content)) return undefined;
      for (const block of content) {
        if (block?.type === 'image' && block.attachment?.attachmentId === id) return block.attachment;
        if (block?.type === 'tool-result') { const nested = find(block.content); if (nested) return nested; }
      }
    }
    let ref;
    const generated = new Set();
    if (sinceSeq !== undefined) for (let seq = sinceSeq; seq < session.seq; ++seq) {
      const event = session.eventAt?.(seq);
      if (event?.type !== 'assistant/message') continue;
      for (const block of event.data?.message?.content ?? []) {
        if (block?.type === 'tool-call' && block.name === 'codex_image_generate' && typeof block.id === 'string') generated.add(block.id);
      }
    }
    for (let seq = (session?.seq ?? 0)-1; seq >= (sinceSeq ?? 0); --seq) {
      const event = session.eventAt?.(seq);
      if (!event || !['user/message','assistant/message','tool/result'].includes(event.type)) continue;
      if (sinceSeq !== undefined && (event.type !== 'tool/result' || !generated.has(event.data?.message?.toolCallId))) continue;
      if (event.type === 'user/message' && event.data?.source?.kind !== 'user') continue;
      if (event.type === 'tool/result' && event.data?.message?.isError) continue;
      ref = find(event.data?.message?.content ?? event.data?.content);
      if (ref) break;
    }
    if (!ref && sinceSeq === undefined) {
      for (const m of (session?.deriveMessages?.() ?? []).toReversed()) {
        if (!['assistant','tool'].includes(m.role) && (m.role !== 'user' || m.source?.kind !== 'user')) continue;
        ref = find(m.content); if (ref) break;
      }
    }
    if (!ref) refuse('bad-image','本会话里没找到这张图片；请先生成或读取选中的图片。');
    const kind = request.kind === 'meme' ? 'meme' : 'image';
    const description = describeMedia(request,kind);
    const stored = await attachments.readImage(ref,signal);
    if (!MIME.has(stored.ref.mediaType)) refuse('bad-image','该图片格式不受支持。');
    if (stored.data.byteLength > maxBytes) refuse('bad-image',limitMessage);
    return {ref:stored.ref,kind,description};
  }
  return {upload,fromMeme,search,fromSession,getBytes,limits:{maxImageBytes:maxBytes}};
}
