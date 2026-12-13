import { openSync, closeSync, constants, readFileSync, renameSync, unlinkSync, writeFileSync, fsyncSync, fstatSync, lstatSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { parseOneBotConfig } from './onebot.mjs';

export class QqSettingError extends Error {
  constructor(message) { super(message); this.code = 'qq-config'; }
}
const fail = (message) => { throw new QqSettingError(message); };
const DEFAULT = Object.freeze({ enabled:false, port:3001, groupId:'', botId:'', allowedUsers:[], accessToken:'' });
const same = (x,y) => JSON.stringify(x) === JSON.stringify(y);
const id = (val, message) => {
  if (typeof val !== 'string' || !/^\d{1,20}$/u.test(val.trim())) fail(message);
  return val.trim();
};

export function openQqSettings(path, { connect, submit }) {
  let current = DEFAULT;
  let client;
  let problem = null;
  let closed = false;
  function replace(next) {
    client?.close(); client = undefined;
    current = next;
    problem = null;
    if (next.enabled) {
      try { client = connect(parseOneBotConfig(next), { submit, warn:(code) => { if (!closed) problem = code; } }); }
      catch { problem = 'connect-failed'; }
    }
  }
  function load() {
    let fd;
    try {
      // No symlink following or read from an unexpectedly large/nonregular file.
      fd = openSync(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
      const stat = fstatSync(fd);
      if (!stat.isFile() || stat.size > 8192 || (stat.mode & 0o077) || (typeof process.getuid === 'function' && stat.uid !== process.getuid())) throw Error('not a private config file');
      const loaded = JSON.parse(readFileSync(fd, 'utf8'));
      if (typeof loaded?.enabled !== 'boolean') throw Error('invalid stored settings');
      if (loaded.enabled || loaded.accessToken) parseOneBotConfig({ ...loaded, enabled:true });
      const cfg = { ...DEFAULT };
      for (const key of Object.keys(DEFAULT)) if (Object.hasOwn(loaded,key)) cfg[key] = loaded[key];
      replace(cfg);
    } catch (error) { if (error?.code !== 'ENOENT') problem = 'invalid-config'; }
    finally { if (fd !== undefined) closeSync(fd); }
  }
  function write(value) {
    const temp = `${path}.${randomUUID()}.tmp`;
    let fd;
    try {
      const old = lstatSync(path,{throwIfNoEntry:false});
      if (old && !old.isFile()) fail('配置路径不是普通文件。');
      fd = openSync(temp,'wx',0o600);
      writeFileSync(fd, `${JSON.stringify(value,null,2)}\n`, 'utf8');
      fsyncSync(fd);
      closeSync(fd); fd = undefined;
      renameSync(temp,path);
    } finally {
      if (fd !== undefined) closeSync(fd);
      try { unlinkSync(temp); } catch (error) { if (error?.code !== 'ENOENT') throw error; }
    }
  }
  function status() { return { enabled:current.enabled, connected:client?.status().connected ?? false, problem }; }
  function snapshot() {
    const { groupId, botId, port, allowedUsers } = current;
    return { ...status(), groupId, botId, port, allowedUsers:Array.isArray(allowedUsers) ? [...allowedUsers] : [], hasToken:Boolean(current.accessToken) };
  }
  load();
  return {
    status, snapshot,
    save(payload) {
      if (closed) fail('QQ 桥接尚未载入。');
      if (typeof payload?.enabled !== 'boolean') fail('请选择启用或停用。');
      if (!payload.enabled) {
        // An immediate off control should not require the user to re-enter fields.
        const next = { ...current, enabled:false };
        if (!same(current,next) || problem === 'invalid-config') { write(next); replace(next); }
        return snapshot();
      }
      const port = payload.port;
      if (!Number.isInteger(port) || port < 1024 || port > 65535) fail('端口请填 1024–65535，例如 3001。');
      const groupId = id(payload.groupId,'请填写纯数字的目标 QQ 群号。');
      const botId = id(payload.botId,'请填写纯数字的机器人 QQ 号。');
      if (!Array.isArray(payload.allowedUsers) || payload.allowedUsers.length < 1 || payload.allowedUsers.length > 10) fail('请填 1–10 个允许发言的 QQ 号。');
      const allowedUsers = [...new Set(payload.allowedUsers.map((v) => id(v,'允许发言的 QQ 号须为纯数字。')))];
      if (allowedUsers.includes(botId)) fail('机器人自己的 QQ 号不要列为发言人。');
      const entered = typeof payload.accessToken === 'string' ? payload.accessToken.trim() : '';
      if (!entered && (current.groupId !== groupId || current.botId !== botId || current.port !== port)) fail('更换群、机器人帐号或端口时，请重新输入 OneBot 令牌。');
      const accessToken = entered || current.accessToken;
      if (!/^[\x21-\x7E]{16,200}$/u.test(accessToken)) fail('请在 NapCat/OneBot 设置访问令牌，再填入同一令牌（16–200 个非空格 ASCII 字符）。');
      const next = { enabled:true, port, groupId, botId, allowedUsers, accessToken };
      parseOneBotConfig(next);
      if (!same(current,next)) { write(next); replace(next); }
      return snapshot();
    },
    close() { if (!closed) { closed = true; client?.close(); client = undefined; } }
  };
}
