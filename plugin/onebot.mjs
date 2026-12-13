import { createHash, randomUUID } from 'node:crypto';

const asId = (v) => (typeof v === 'string' || Number.isSafeInteger(v)) && /^\d{1,20}$/u.test(String(v)) ? String(v) : null;
const asMessageId = (v) => (typeof v === 'string' || Number.isSafeInteger(v)) && /^-?\d{1,20}$/u.test(String(v)) ? String(v) : null;
const MAX_INPUT = 65_536;
const MINUTE = 60_000;
export const QQ_REQUEST_PREFIX = 'nest-qq:';

export function parseOneBotConfig(input) {
  if (input?.enabled !== true) return null;
  const groupId = asId(input.groupId);
  const botId = asId(input.botId);
  const users = new Set(Array.isArray(input.allowedUsers) ? input.allowedUsers.map(asId) : []);
  const port = input.port ?? 3001;
  if (!groupId || !botId || !users.size || users.size > 10 || users.has(null) || users.has(botId) || !Number.isInteger(port) || port < 1024 || port > 65535 || typeof input.accessToken !== 'string' || !/^[\x21-\x7E]{16,200}$/u.test(input.accessToken)) {
    throw new TypeError('QQ config needs loopback port, bot/group IDs, a sender allowlist and a local access token');
  }
  return { groupId, botId, users, port, accessToken:input.accessToken };
}

export function parseIncoming(config, wire, now = Date.now()) {
  const sender = asId(wire?.user_id);
  const messageId = asMessageId(wire?.message_id);
  if (wire?.post_type !== 'message' || wire.message_type !== 'group' || asId(wire.group_id) !== config.groupId || asId(wire.self_id) !== config.botId || !sender || !config.users.has(sender) || sender === config.botId || !messageId || !Number.isSafeInteger(wire.time) || Math.abs(now - wire.time * 1000) > 2 * MINUTE || !Array.isArray(wire.message)) return null;
  // Text only. Files, images, URLs in attachments, voice, forwards and bot @ are not expanded.
  const text = wire.message.filter((s) => s?.type === 'text' && typeof s.data?.text === 'string').map((s) => s.data.text).join('').trim();
  if (!text || text.length > 4000 || /^\//u.test(text)) return null;
  const bytes = createHash('sha256').update(JSON.stringify(['onebot-v1', config.botId, config.groupId, messageId])).digest().subarray(0,16);
  bytes[6] = (bytes[6]&15)|64; bytes[8] = (bytes[8]&63)|128;
  const hex = bytes.toString('hex');
  const clientId = `${hex.slice(0,8)}-${hex.slice(8,12)}-${hex.slice(12,16)}-${hex.slice(16,20)}-${hex.slice(20)}`;
  return { text, clientId, sender, messageId };
}

export function connectOneBot(config, { submit, warn = () => {}, Socket = WebSocket, now = Date.now, retryMin = 2500, retryMax = 60_000 } = {}) {
  let socket;
  let reconnect;
  let healthTimer;
  let closed = false;
  let verified = false;
  let wait = retryMin;
  let rate = [];
  const accepted = new Map();
  const pending = new Map();
  const warnCode = (code) => warn(code);
  function send(ws, action, params, echo = randomUUID()) {
    if (socket !== ws || ws.readyState !== 1 || ws.bufferedAmount > MAX_INPUT) return false;
    try { ws.send(JSON.stringify({ action, params, echo })); return true; }
    catch { return false; }
  }
  function handleEvent(ws, wire) {
    if (!verified) return;
    const at = now();
    const value = parseIncoming(config, wire, at);
    if (!value) return;
    for (const [key, expires] of accepted) if (expires <= at) accepted.delete(key);
    if (accepted.has(value.clientId)) return;
    rate = rate.filter((t) => t + MINUTE > at);
    if (rate.length >= 8) { warnCode('input-rate-limit'); return; }
    rate.push(at);
    accepted.set(value.clientId, at + 3 * MINUTE);
    try {
      submit(value, ({ alias, text }) => {
        if (closed || socket !== ws || !verified || typeof text !== 'string' || !text.trim()) return;
        // Explicit text segment: literal [CQ:] syntax or paths in model output never become actions.
        const label = String(alias).replace(/[\r\n]/gu, ' ').slice(0,40);
        const chars = Array.from(text.trim());
        const limited = chars.slice(0, 1600).join('') + (chars.length > 1600 ? '\n[…]（余下内容见小窝）' : '');
        const echo = randomUUID();
        if (!send(ws, 'send_group_msg', { group_id:config.groupId, message:[{ type:'text', data:{ text:`${label}：${limited}` } }] }, echo)) { warnCode('send-not-confirmed'); return; }
        const timeout = setTimeout(() => { pending.delete(echo); warnCode('send-not-confirmed'); }, 10_000);
        timeout.unref?.(); pending.set(echo, timeout);
      });
    } catch (error) { warnCode(error?.code === 'empty-room' ? 'empty-room' : 'admission-not-confirmed'); }
  }
  function open() {
    if (closed) return;
    let ws;
    try {
      ws = new Socket(`ws://127.0.0.1:${config.port}`, { headers:{ Authorization:`Bearer ${config.accessToken}` } });
    } catch { warnCode('connect-failed'); schedule(); return; }
    socket = ws; verified = false;
    const identity = randomUUID();
    healthTimer = setTimeout(() => { if (socket === ws && !verified) { warnCode('login-not-confirmed'); ws.close(); } }, 12_000);
    healthTimer.unref?.();
    ws.addEventListener('open', () => { if (!send(ws, 'get_login_info', {}, identity)) ws.close(); });
    ws.addEventListener('message', ({ data }) => {
      if (closed || socket !== ws || typeof data !== 'string' || data.length > MAX_INPUT) return;
      let wire; try { wire = JSON.parse(data); } catch { return; }
      if (wire?.echo === identity && !verified) {
        if (wire.status !== 'ok' || asId(wire.data?.user_id) !== config.botId) { warnCode('login-id-mismatch'); ws.close(); return; }
        verified = true; wait = retryMin; clearTimeout(healthTimer); warnCode(null);
        return;
      }
      if (pending.has(wire?.echo)) {
        clearTimeout(pending.get(wire.echo)); pending.delete(wire.echo);
        if (wire.status !== 'ok') warnCode('send-rejected');
        return;
      }
      handleEvent(ws, wire);
    });
    ws.addEventListener('error', () => { if (socket === ws && !closed) warnCode('socket-error'); });
    ws.addEventListener('close', () => {
      if (socket !== ws) return;
      socket = undefined; verified = false; clearTimeout(healthTimer);
      for (const t of pending.values()) clearTimeout(t);
      pending.clear(); schedule();
    });
  }
  function schedule() {
    if (closed) return;
    clearTimeout(reconnect);
    reconnect = setTimeout(open, wait); reconnect.unref?.();
    wait = Math.min(retryMax, wait * 2);
  }
  open();
  return {
    status: () => ({ connected:verified, enabled:!closed }),
    close() {
      closed = true; verified = false; clearTimeout(reconnect); clearTimeout(healthTimer);
      for (const t of pending.values()) clearTimeout(t);
      pending.clear(); accepted.clear(); socket?.close(); socket = undefined;
    }
  };
}
