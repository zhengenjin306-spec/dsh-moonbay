import { DatabaseSync } from 'node:sqlite';
import { randomUUID, randomInt } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

export const NEST_ID = 'nest';
const LIVE = "'admitting','queued','running','mixed','stopping'";
const SCHEMA = `
CREATE TABLE IF NOT EXISTS owners (slot INTEGER PRIMARY KEY CHECK(slot=1), pid INTEGER NOT NULL, token TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS rooms (id TEXT PRIMARY KEY, kind TEXT NOT NULL CHECK(kind IN ('group','direct')), title TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS members (
  id TEXT PRIMARY KEY, room_id TEXT NOT NULL REFERENCES rooms(id), alias TEXT NOT NULL,
  session_id TEXT NOT NULL, created_at REAL NOT NULL, joined_at INTEGER NOT NULL, left_at INTEGER,
  UNIQUE(room_id, session_id, created_at), UNIQUE(room_id, alias));
CREATE TABLE IF NOT EXISTS messages (
  seq INTEGER PRIMARY KEY AUTOINCREMENT, id TEXT NOT NULL UNIQUE, room_id TEXT NOT NULL REFERENCES rooms(id),
  member_id TEXT REFERENCES members(id), author TEXT NOT NULL, body TEXT NOT NULL,
  published_at INTEGER NOT NULL, replies_to TEXT REFERENCES messages(id), delivery_id TEXT UNIQUE, truncated INTEGER NOT NULL DEFAULT 0,
  client_id TEXT, fingerprint TEXT, UNIQUE(room_id, client_id));
CREATE INDEX IF NOT EXISTS messages_room_seq ON messages(room_id,seq);
CREATE TABLE IF NOT EXISTS deliveries (
  id TEXT PRIMARY KEY, message_id TEXT NOT NULL REFERENCES messages(id), member_id TEXT NOT NULL REFERENCES members(id),
  session_id TEXT NOT NULL, created_at REAL NOT NULL, status TEXT NOT NULL, reason TEXT,
  turn INTEGER, input_seq INTEGER, output_seq INTEGER, updated_at INTEGER NOT NULL,
  UNIQUE(message_id, member_id));
CREATE UNIQUE INDEX IF NOT EXISTS deliveries_session_active ON deliveries(session_id) WHERE status IN (${LIVE});
CREATE INDEX IF NOT EXISTS deliveries_parent ON deliveries(message_id);
`;

export class NestError extends Error {
  constructor(code, message) { super(message); this.code = code; }
}
const fail = (code, message) => { throw new NestError(code, message); };
function containsMention(text, alias) {
  const literal = alias.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(?:^|[\\s，。！？、；：「（])[@＠]${literal}(?=$|[\\s，。！？、；：,.!?;:)）])`, 'u').test(text.normalize('NFC'));
}
function pidAlive(pid) {
  try { process.kill(pid, 0); return true; } catch (error) { return error?.code !== 'ESRCH'; }
}
export function openStore(path, { clock = Date.now } = {}) {
  if (path !== ':memory:') mkdirSync(dirname(path), { mode: 0o700, recursive: true });
  const db = new DatabaseSync(path);
  const one = (sql, ...args) => db.prepare(sql).get(...args) ?? null;
  const many = (sql, ...args) => db.prepare(sql).all(...args);
  const run = (sql, ...args) => db.prepare(sql).run(...args);
  const token = randomUUID();
  let closed = false;
  function txn(fn) {
    db.exec('BEGIN IMMEDIATE');
    try { const value = fn(); db.exec('COMMIT'); return value; }
    catch (error) { db.exec('ROLLBACK'); throw error; }
  }
  try {
    db.exec('PRAGMA busy_timeout=2000; PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL;');
    txn(() => {
      const v = one('PRAGMA user_version').user_version;
      if (v > 1) fail('future-schema', '群聊库版本比插件新。');
      if (v === 0) { db.exec(SCHEMA); db.exec('PRAGMA user_version=1'); }
      // Additive v1 extension; old clients can still read every message and reply.
      db.exec('CREATE TABLE IF NOT EXISTS message_mentions (message_id TEXT PRIMARY KEY REFERENCES messages(id), aliases TEXT NOT NULL)');
      db.exec('CREATE TABLE IF NOT EXISTS message_media (message_id TEXT PRIMARY KEY REFERENCES messages(id), ref_json TEXT NOT NULL, kind TEXT NOT NULL, description TEXT NOT NULL)');
      db.exec('CREATE TABLE IF NOT EXISTS message_media_extra (message_id TEXT NOT NULL REFERENCES messages(id), position INTEGER NOT NULL, ref_json TEXT NOT NULL, kind TEXT NOT NULL, description TEXT NOT NULL, PRIMARY KEY(message_id,position))');
      // Only messages published after this feature is enabled enter the unread queue.
      db.exec('CREATE TABLE IF NOT EXISTS message_unread (member_id TEXT NOT NULL REFERENCES members(id), message_id TEXT NOT NULL REFERENCES messages(id), text_seen INTEGER NOT NULL DEFAULT 0, image_offset INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(member_id,message_id))');
      db.exec(`CREATE TABLE IF NOT EXISTS nest_wall(message_id TEXT NOT NULL REFERENCES messages(id), position INTEGER NOT NULL, PRIMARY KEY(message_id,position));`);
      const unreadColumns = new Set(many('PRAGMA table_info(message_unread)').map((row) => row.name));
      if (!unreadColumns.has('text_seen')) db.exec('ALTER TABLE message_unread ADD COLUMN text_seen INTEGER NOT NULL DEFAULT 0');
      if (!unreadColumns.has('image_offset')) db.exec('ALTER TABLE message_unread ADD COLUMN image_offset INTEGER NOT NULL DEFAULT 0');
      const owner = one('SELECT pid FROM owners WHERE slot=1');
      if (owner && pidAlive(owner.pid)) fail('store-busy', '另一个 DSH 实例正在使用小窝。');
      run('INSERT OR REPLACE INTO owners VALUES (1,?,?)', process.pid, token);
      run('INSERT OR IGNORE INTO rooms VALUES (?,?,?)', NEST_ID, 'group', '月湾');
      run(`UPDATE deliveries SET status='unconfirmed',reason='host-restart',updated_at=? WHERE status IN (${LIVE})`, clock());
    });
  } catch (error) { db.close(); throw error; }
  const member = (id) => one('SELECT * FROM members WHERE room_id=? AND id=? AND left_at IS NULL', NEST_ID, id);
  const delivery = (id) => one('SELECT * FROM deliveries WHERE id=?', id);
  const mediaOf = (id) => {
    const row = one('SELECT mm.ref_json,mm.kind,mm.description FROM message_media mm JOIN messages m ON m.id=mm.message_id WHERE mm.message_id=? AND m.room_id=?',id,NEST_ID);
    return row && {ref:JSON.parse(row.ref_json),kind:row.kind,description:row.description};
  };
  const mediaListOf = (id) => {
    const first = mediaOf(id);
    if (!first) return [];
    return [first, ...many('SELECT ref_json,kind,description FROM message_media_extra WHERE message_id=? ORDER BY position', id).map((row) => ({ref:JSON.parse(row.ref_json),kind:row.kind,description:row.description}))];
  };
  const saveMedia = (id, media) => {
    const list = Array.isArray(media) ? media : media ? [media] : [];
    if (!list.length) return;
    const [first, ...rest] = list;
    run('INSERT INTO message_media VALUES (?,?,?,?)',id,JSON.stringify(first.ref),first.kind,first.description);
    rest.forEach((item,i) => run('INSERT INTO message_media_extra VALUES (?,?,?,?,?)',id,i+1,JSON.stringify(item.ref),item.kind,item.description));
  };
  const quote = id => id ? one(`SELECT id,seq,author,substr(body,1,100) AS excerpt,length(body)>100 AS clipped FROM messages WHERE room_id=? AND id=?`,NEST_ID,id) : null;
  const timeline = (limit = 60, before = Infinity) => {
    if (!Number.isSafeInteger(before)) before = Number.MAX_SAFE_INTEGER;
    return many('SELECT m.seq,m.id,m.member_id,m.author,m.body,m.published_at,m.replies_to,m.truncated,mm.aliases AS mention_json,im.kind AS media_kind,im.description AS media_description FROM messages m LEFT JOIN message_mentions mm ON mm.message_id=m.id LEFT JOIN message_media im ON im.message_id=m.id WHERE m.room_id=? AND m.seq<? ORDER BY m.seq DESC LIMIT ?', NEST_ID, before, limit).reverse()
      .map(({ mention_json,media_kind,media_description, ...message }) => ({ ...message, ...(message.replies_to ? {quote:quote(message.replies_to)} : {}), mentions:mention_json === null ? [] : JSON.parse(mention_json), ...(media_kind ? {media:{kind:media_kind,description:media_description}, mediaList:mediaListOf(message.id).map(({kind,description}) => ({kind,description}))} : {}) }));
  };
  return {
    member, delivery, timeline, mediaOf, mediaListOf,
    context(id) {
      const target = typeof id === 'string' && quote(id);
      if (!target) fail('missing-post','找不到这条群消息。');
      const next = one('SELECT seq FROM messages WHERE room_id=? AND seq>? ORDER BY seq LIMIT 1 OFFSET 10',NEST_ID,target.seq);
      return { target:id, messages:timeline(21,next?.seq) };
    },
    pin({messageId,index,pinned}) {
      if (typeof messageId !== 'string' || !Number.isInteger(index) || index<0 || index>=20 || typeof pinned !== 'boolean' || !mediaListOf(messageId)[index]) fail('bad-image','群图片不存在。');
      run(pinned ? 'INSERT OR IGNORE INTO nest_wall VALUES (?,?)' : 'DELETE FROM nest_wall WHERE message_id=? AND position=?',messageId,index);
      return {pinned};
    },
    browse({mode,q='',memberId='',from=0,until=Number.MAX_SAFE_INTEGER,cursor}) {
      const gallery = mode !== 'search';
      if (!['search','album','wall'].includes(mode) || typeof q!=='string' || q.length>160 || typeof memberId!=='string' || !Number.isSafeInteger(from) || !Number.isSafeInteger(until) || from>=until || (cursor!=null && (!Number.isSafeInteger(cursor.seq) || !Number.isSafeInteger(cursor.position)))) fail('bad-filter','请检查查询条件。');
      const clauses=['m.room_id=?','m.published_at>=?','m.published_at<?'];
      const args=[NEST_ID,from,until];
      if (memberId==='self') clauses.push('m.member_id IS NULL');
      else if (memberId) { clauses.push('m.member_id=?'); args.push(memberId); }
      if (q.trim()) { clauses.push(`instr(lower(m.body || ' ' || m.author ${gallery ? "|| ' ' || i.description" : ''}),lower(?))>0`); args.push(q.trim()); }
      if (cursor) { clauses.push(gallery?'(m.seq,i.position)<(?,?)':'m.seq<?'); args.push(cursor.seq); if(gallery) args.push(cursor.position); }
      const images = gallery ? `JOIN (SELECT message_id,0 position,description FROM message_media UNION ALL SELECT message_id,position,description FROM message_media_extra) i ON i.message_id=m.id
        ${mode==='wall'?'JOIN':'LEFT JOIN'} nest_wall w ON w.message_id=m.id AND w.position=i.position` : '';
      const items=many(`SELECT m.id,m.seq,m.author,m.member_id,m.published_at,substr(m.body,1,180) body,
        ${gallery?'i.position,i.description,w.message_id IS NOT NULL pinned':'0 position'} FROM messages m ${images}
        WHERE ${clauses.join(' AND ')} ORDER BY m.seq DESC${gallery?',i.position DESC':''} LIMIT 25`,...args);
      const more=items.length>24;
      if(more) items.pop();
      const last=items.at(-1);
      return {items,next:more?{seq:last.seq,position:last.position}:null};
    },
    unread(memberId, currentMessageId) {
      return many(`SELECT m.id,m.author,m.body,m.seq,m.replies_to,m.delivery_id,u.text_seen,u.image_offset,mm.aliases AS mention_json FROM message_unread u JOIN messages m ON m.id=u.message_id
        LEFT JOIN message_mentions mm ON mm.message_id=m.id
        WHERE u.member_id=? AND m.room_id=? AND m.seq < (SELECT seq FROM messages WHERE id=?) ORDER BY m.seq`, memberId, NEST_ID, currentMessageId)
        .map(({mention_json,...row}) => ({ ...row, ...(!row.delivery_id && row.replies_to ? {quote:quote(row.replies_to)} : {}), mentions:mention_json ? JSON.parse(mention_json) : [], media:mediaListOf(row.id) }));
    },
    active(sessionId) { return one(`SELECT * FROM deliveries WHERE session_id=? AND status IN (${LIVE})`, sessionId); },
    add({ alias, sessionId, createdAt }) {
      return txn(() => {
        const found = one('SELECT * FROM members WHERE room_id=? AND session_id=? AND created_at=?', NEST_ID, sessionId, createdAt);
        const used = one('SELECT id FROM members WHERE room_id=? AND alias=?', NEST_ID, alias);
        if (used && used.id !== found?.id) fail('name-in-use', '群里已有这个名字。');
        if (found && found.left_at === null) {
          if (found.alias === alias) return found;
          fail('already-member', '这个原会话已经在群里。');
        }
        if (one('SELECT COUNT(*) AS n FROM members WHERE room_id=? AND left_at IS NULL', NEST_ID).n >= 32) fail('room-full', '小窝当前最多 32 位 AI 成员。');
        if (found) { run('UPDATE members SET left_at=NULL,alias=? WHERE id=?', alias, found.id); return member(found.id); }
        const id = randomUUID();
        run('INSERT INTO members VALUES (?,?,?,?,?,?,NULL)', id, NEST_ID, alias, sessionId, createdAt, clock());
        return member(id);
      });
    },
    rebind(from, to) {
      return txn(() => {
        const old = one('SELECT * FROM members WHERE room_id=? AND session_id=? AND created_at=? AND left_at IS NULL', NEST_ID, from.id, from.createdAt);
        if (!old) return null;
        if (one('SELECT id FROM members WHERE room_id=? AND session_id=?', NEST_ID, to.id)) fail('binding-conflict', '目标会话已有小窝成员记录，原绑定未更改。');
        const pending = many(`SELECT id FROM deliveries WHERE member_id=? AND session_id=? AND status IN (${LIVE})`, old.id, from.id);
        run(`UPDATE deliveries SET status='unconfirmed',reason='session-rewound',updated_at=? WHERE member_id=? AND session_id=? AND status IN (${LIVE})`, clock(), old.id, from.id);
        run('UPDATE members SET session_id=?,created_at=? WHERE id=?', to.id, to.createdAt, old.id);
        return { memberId:old.id, pending };
      });
    },
    remove(id) {
      return txn(() => {
        const row = member(id);
        if (!row) fail('unknown-member', '这个成员不在群里。');
        if (one(`SELECT id FROM deliveries WHERE member_id=? AND status IN (${LIVE})`, id)) fail('member-busy', '先停止或等这位成员发完。');
        run('UPDATE members SET left_at=? WHERE id=?', clock(), id);
      });
    },
    send({ clientId, text, mentionIds, replyTo = null, source = 'web', sender, deliveryPrefix = '', followCount = 2, firstSpeaker = 'all', supersede = [], media = null }) {
      return txn(() => {
        // Resolve the sender from native session identity, never from an alias or member ID supplied by the caller.
        const author = source === 'member' ? one('SELECT * FROM members WHERE room_id=? AND session_id=? AND created_at=? AND left_at IS NULL', NEST_ID, sender.sessionId, sender.createdAt) : null;
        if (source === 'member' && !author) fail('sender-not-member', '请在已加入小窝的原会话里发言。');
        const fingerprint = JSON.stringify([author ? `member:${author.id}` : source === 'qq' ? 'qq-group' : 'group', text, mentionIds]);
        const images = Array.isArray(media) ? media : media ? [media] : [];
        let versioned = images.length === 1 ? JSON.stringify([fingerprint,followCount,images[0].ref.attachmentId,images[0].kind,images[0].description]) : images.length ? JSON.stringify([fingerprint,followCount,images.map((item) => [item.ref.attachmentId,item.kind,item.description])]) : source === 'web' ? JSON.stringify([fingerprint,followCount]) : fingerprint;
        if (source === 'web' && firstSpeaker !== 'all') versioned = JSON.stringify([versioned, firstSpeaker]);
        const parent = typeof replyTo === 'string' && quote(replyTo);
        if (replyTo !== null && (!parent || source !== 'web')) fail('bad-quote','引用的群消息不存在。');
        if (parent) versioned = JSON.stringify([versioned,'quote',replyTo]);
        const duplicate = one('SELECT id,fingerprint FROM messages WHERE room_id=? AND client_id=?', NEST_ID, clientId);
        if (duplicate) {
          if (duplicate.fingerprint !== versioned && (parent || media || duplicate.fingerprint !== fingerprint)) fail('duplicate-id', '重发请求的内容不一致。');
          return { messageId: duplicate.id, deliveries: [], author:author?.alias, duplicate: true };
        }
        // Take the current room membership snapshot in the same transaction as the message.
        const selected = many('SELECT * FROM members WHERE room_id=? AND left_at IS NULL ORDER BY joined_at,id', NEST_ID);
        if (!selected.length) fail('empty-room', '先添加群成员，再发消息。');
        const byId = new Map(selected.map((m) => [m.id, m]));
        if (source === 'web' && firstSpeaker !== 'all' && firstSpeaker !== 'random' && !byId.has(firstSpeaker)) fail('unknown-member', '首位发言成员已退群，请重新选择。');
        const firstId = source !== 'web' || firstSpeaker === 'all' ? null : firstSpeaker === 'random' ? selected[randomInt(selected.length)].id : firstSpeaker;
        const reminders = source === 'qq' ? selected.filter((m) => containsMention(text, m.alias)).map((m) => m.id) : mentionIds;
        if (reminders.some((id) => !byId.has(id))) fail('unknown-member', '被 @ 的成员已退群，请重新选择。');
        const mentions = reminders.map((id) => byId.get(id).alias);
        const id = randomUUID();
        const at = clock();
        run('INSERT INTO messages (id,room_id,member_id,author,body,published_at,client_id,fingerprint,replies_to) VALUES (?,?,?,?,?,?,?,?,?)', id, NEST_ID, author?.id ?? null, author?.alias ?? (source === 'qq' ? 'QQ · 你' : '你'), text, at, clientId, versioned,replyTo);
        if (mentions.length) run('INSERT INTO message_mentions VALUES (?,?)', id, JSON.stringify(mentions));
        saveMedia(id,media);
        for (const m of selected) if (m.id !== author?.id) run('INSERT OR IGNORE INTO message_unread (member_id,message_id) VALUES (?,?)', m.id, id);
        const superseded = supersede.filter((id) => run(`UPDATE deliveries SET status='stopped',reason='follow-superseded',updated_at=? WHERE id=? AND status IN (${LIVE})`, at, id).changes === 1);
        const mentioned = new Set(reminders);
        const created = selected.filter((m) => m.id !== author?.id).map((m) => {
          const deliveryId = `${deliveryPrefix}${randomUUID()}`;
          const deferred = firstId !== null && firstId !== m.id;
          const busy = !deferred && one(`SELECT id FROM deliveries WHERE session_id=? AND status IN (${LIVE})`, m.session_id) !== null;
          run('INSERT INTO deliveries (id,message_id,member_id,session_id,created_at,status,reason,updated_at) VALUES (?,?,?,?,?,?,?,?)', deliveryId, id, m.id, m.session_id, m.created_at, deferred ? 'deferred' : busy ? 'failed' : 'admitting', deferred ? 'awaiting-read' : busy ? 'member-busy' : null, at);
          return { ...delivery(deliveryId), alias: m.alias, mentioned: mentioned.has(m.id) };
        });
        return { ...(parent ? {quote:parent} : {}), messageId:id, deliveries:created, mentions, superseded, author:author?.alias, media, duplicate:false };
      });
    },
    replyPost(deliveryId) {
      return one('SELECT id,member_id FROM messages WHERE room_id=? AND delivery_id=?', NEST_ID, deliveryId);
    },
    publicPost(messageId) {
      return one('SELECT id,member_id FROM messages WHERE room_id=? AND id=?',NEST_ID,messageId);
    },
    followUp(postId, recipient, deliveryPrefix) {
      return txn(() => {
        const post = one(`SELECT p.* FROM messages p JOIN deliveries d ON d.id=p.delivery_id
          JOIN members m ON p.member_id=m.id WHERE p.id=? AND p.room_id=? AND d.status='replied'
          AND m.left_at IS NULL AND d.session_id=m.session_id AND d.created_at=m.created_at`, postId, NEST_ID);
        const target = member(recipient.member_id);
        if (!post || !target || post.member_id === target.id || target.session_id !== recipient.session_id || target.created_at !== recipient.created_at) return null;
        if (!one('SELECT 1 AS present FROM message_unread WHERE member_id=? AND message_id=?',target.id,post.id)) return null;
        if (one(`SELECT id FROM deliveries WHERE session_id=? AND status IN (${LIVE})`, target.session_id)) return null;
        const id = `${deliveryPrefix}${randomUUID()}`;
        const inserted = run(`INSERT INTO deliveries (id,message_id,member_id,session_id,created_at,status,updated_at)
          VALUES (?,?,?,?,?,'admitting',?) ON CONFLICT(message_id,member_id) DO NOTHING`, id, post.id, target.id, target.session_id, target.created_at, clock());
        return inserted.changes ? { messageId:post.id, author:post.author, text:post.body, media:mediaListOf(post.id), deliveries:[{ ...delivery(id), alias:target.alias }] } : null;
      });
    },
    mark(id, { status, reason = null, turn = null, inputSeq = null, outputSeq = null, text, truncated = false, media = null, seenMessages = null }) {
      const at = clock();
      return txn(() => {
        const row = one(`SELECT d.*,m.alias FROM deliveries d JOIN members m ON m.id=d.member_id WHERE d.id=? AND d.status IN (${LIVE})`, id);
        if (!row) return false;
        if (status === 'replied') {
          if ((!text && !media) || !Number.isSafeInteger(inputSeq) || !Number.isSafeInteger(outputSeq) || outputSeq <= inputSeq) fail('bad-correlation', '回执与回复无法对应。');
          const postId = randomUUID();
          run('INSERT INTO messages (id,room_id,member_id,author,body,published_at,replies_to,delivery_id,truncated) VALUES (?,?,?,?,?,?,?,?,?)',postId,NEST_ID,row.member_id,row.alias,text,at,row.message_id,id,Number(truncated));
          saveMedia(postId,media);
          for (const m of many('SELECT id FROM members WHERE room_id=? AND left_at IS NULL AND id<>?', NEST_ID,row.member_id))
            run('INSERT OR IGNORE INTO message_unread (member_id,message_id) VALUES (?,?)',m.id,postId);
        }
        if (Array.isArray(seenMessages) && Number.isSafeInteger(inputSeq)) {
          run('DELETE FROM message_unread WHERE member_id=? AND message_id=?',row.member_id,row.message_id);
          run("UPDATE deliveries SET status='seen',reason=NULL,updated_at=? WHERE member_id=? AND message_id=? AND status='deferred'",at,row.member_id,row.message_id);
          for (const seen of seenMessages) {
            const unread = one('SELECT image_offset FROM message_unread WHERE member_id=? AND message_id=?',row.member_id,seen.id);
            if (!unread || unread.image_offset !== seen.offset) continue;
            const next = seen.offset + seen.count;
            if (next >= seen.total) {
              run('DELETE FROM message_unread WHERE member_id=? AND message_id=?',row.member_id,seen.id);
              run("UPDATE deliveries SET status='seen',reason=NULL,updated_at=? WHERE member_id=? AND message_id=? AND status='deferred'",at,row.member_id,seen.id);
            } else run('UPDATE message_unread SET text_seen=1,image_offset=? WHERE member_id=? AND message_id=?',next,row.member_id,seen.id);
          }
        }
        run('UPDATE deliveries SET status=?,reason=?,turn=COALESCE(?,turn),input_seq=COALESCE(?,input_seq),output_seq=COALESCE(?,output_seq),updated_at=? WHERE id=?', status, reason, turn, inputSeq, outputSeq, at, id);
        return true;
      });
    },
    familyTitle(){return one('SELECT title FROM rooms WHERE id=?',NEST_ID).title},
    setTitle(value){
      const t=typeof value==='string'?value.trim():'';
      if(!t||t.length>32||/[\p{Cc}\p{Cf}]/u.test(t))fail('bad-title','家名请填 1–32 个普通字符。');
      run('UPDATE rooms SET title=? WHERE id=?',t,NEST_ID);return t;
    },
    switchSession(id,sessionId,createdAt){
      return txn(()=>{
        const m=member(id);if(!m)fail('bad-member','请重新选择在群成员。');
        if(m.session_id===sessionId&&m.created_at===createdAt)return;
        if(one(`SELECT 1 FROM deliveries WHERE member_id=? AND status IN (${LIVE})`,id))fail('member-busy','请先停止或等该成员发完。');
        if(one('SELECT 1 FROM members WHERE room_id=? AND session_id=?',NEST_ID,sessionId))fail('binding-conflict','目标已有成员记录，请选择新会话或恢复原成员。');
        run('UPDATE members SET session_id=?,created_at=? WHERE id=?',sessionId,createdAt,id);
      });
    },
    roomBindings() {
      return many('SELECT id,alias,session_id,created_at FROM members WHERE room_id=? AND left_at IS NULL ORDER BY joined_at,id',NEST_ID);
    },
    state({ before } = {}) {
      const messages = timeline(60, before);
      const seen = new Set(messages.map((m) => m.id));
      return {
        room: one('SELECT id,title FROM rooms WHERE id=?', NEST_ID), messages,
        members: many('SELECT id,alias,session_id,joined_at,left_at FROM members WHERE room_id=? ORDER BY joined_at', NEST_ID),
        unreadCounts: many('SELECT u.member_id,COUNT(*) AS count FROM message_unread u JOIN members m ON m.id=u.member_id WHERE m.room_id=? AND m.left_at IS NULL GROUP BY u.member_id',NEST_ID),
        deliveries: many(`SELECT d.id,d.message_id,d.member_id,d.status,d.reason,d.updated_at,m.alias FROM deliveries d JOIN members m ON m.id=d.member_id WHERE m.room_id=? AND (d.status IN (${LIVE}) OR d.message_id IN (SELECT id FROM messages WHERE room_id=? AND seq<? ORDER BY seq DESC LIMIT 60)) ORDER BY d.updated_at`, NEST_ID, NEST_ID, Number.isSafeInteger(before) ? before : Number.MAX_SAFE_INTEGER),
        older: messages.length && one('SELECT seq FROM messages WHERE room_id=? AND seq<? LIMIT 1', NEST_ID, messages[0].seq) ? messages[0].seq : null,
        newest: [...seen].at(-1) ?? null
      };
    },
    close() {
      if (closed) return;
      closed = true;
      try { run('DELETE FROM owners WHERE slot=1 AND token=?', token); } finally { db.close(); }
    }
  };
}
