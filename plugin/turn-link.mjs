// Correlate one explicitly delivered room message with one existing DSH session turn.
// This module never loads a conversation history and never admits a model request.
const MAX_REPLY = 12_000;

function isMeowMemoryContext(data) {
  const { source, content } = data;
  return source?.kind === 'plugin:meow-memory' &&
    (source.form === 'snapshot' || source.form === 'notice') &&
    source.rpcId == null && Array.isArray(content) && content.length === 1 &&
    content[0]?.type === 'text' && typeof content[0].text === 'string';
}

export function createTurnLink({ sessionId, createdAt, requestId, expectedText, expectedImage, allowMemoryContext = false, optionalReply = false }) {
  if (!sessionId || !requestId || !Number.isFinite(createdAt) || typeof expectedText !== 'string' || expectedText.length === 0) throw new TypeError('Incomplete delivery binding');
  const expectedImages = Array.isArray(expectedImage) ? expectedImage : expectedImage ? [expectedImage] : [];
  let turn = null;
  let owned = false;
  let mixed = false;
  let result = null;
  let candidate = null;
  let lastSeq = null;
  let inputSeq = null;
  let memorySeen = false;
  let reasoningOnly = false;
  let usedTool = false;
  let sawText = false;

  function state() {
    if (result) return result;
    if (owned) return { status: mixed ? 'mixed' : 'running', turn, inputSeq };
    return { status: 'waiting' };
  }
  function observe(session, event) {
    if (result || session?.id !== sessionId || session?.header?.createdAt !== createdAt || !Number.isSafeInteger(event?.seq)) return null;
    // An observer may later be fed new frames from a transport retry. Never reprocess an old frame.
    if (lastSeq !== null && event.seq <= lastSeq) return null;
    if (turn !== null && lastSeq !== null && event.seq !== lastSeq + 1) mixed = true;
    lastSeq = event.seq;
    const data = event.data ?? {};
    if (event.type === 'turn/start') {
      if (owned) {
        result = { status: 'unconfirmed', reason: 'lost-turn-boundary' };
        return result;
      }
      turn = data.turn;
      mixed = false;
      memorySeen = false;
      reasoningOnly = usedTool = sawText = false;
      candidate = null;
      return null;
    }
    if (turn == null) return null;
    if (event.type === 'user/message') {
      if (data.source?.kind === 'user' && data.source.rpcId === requestId) {
        const blocks = data.content;
        // Editing a pending native prompt preserves its rpcId. Treat edited content as unverified.
        const exact = !owned && Array.isArray(blocks) && blocks.length === expectedImages.length + 1 && blocks[0]?.type === 'text' && blocks[0].text === expectedText &&
          !expectedImages.some((id, i) => blocks[i + 1]?.type !== 'image' || blocks[i + 1].attachment?.attachmentId !== id);
        if (!exact) mixed = true;
        owned = true;
        inputSeq = event.seq;
        const current = state();
        return mixed && exact ? {...current, verifiedInput:true} : current;
      }
      // Local rooms allow one known host memory prelude, but not real extra inputs,
      // later injections, or messages that merely imitate the plugin in their text.
      if (allowMemoryContext && !owned && !memorySeen && isMeowMemoryContext(data)) {
        memorySeen = true;
        return null;
      }
      // Runtime-context is a host-generated projection, not an independent prompt.
      if (data.source?.kind !== 'runtime-context') {
        mixed = true;
        if (owned) return state();
      }
      return null;
    }
    if (['tool/call','tool/result'].includes(event.type)) usedTool = true;
    if (event.type === 'assistant/message' && data.turn === turn) {
      if (!owned) { mixed = true; return null; }
      const blocks = Array.isArray(data.message?.content) ? data.message.content : [];
      // Intermediate tool-call messages and interrupted output are never returned.
      const text = data.interrupted || blocks.some((b) => b.type === 'tool-call') ? '' : blocks.filter((b) => b.type === 'text' && typeof b.text === 'string').map((b) => b.text).join('\n').trim();
      usedTool ||= blocks.some((b) => b.type === 'tool-call');
      sawText ||= Boolean(text);
      reasoningOnly = !data.interrupted && blocks.length > 0 && blocks.every((b) => b.type === 'reasoning' || (b.type === 'text' && !b.text?.trim())) && blocks.some((b) => b.type === 'reasoning');
      candidate = text ? { seq: event.seq, text: text.slice(0, MAX_REPLY), truncated: text.length > MAX_REPLY } : null;
      return null;
    }
    if (event.type !== 'turn/end' || data.turn !== turn) return null;
    if (!owned) { turn = null; return null; }
    const reason = data.reason?.kind;
    if (mixed) result = { status: 'unconfirmed', reason: 'mixed-or-gapped-turn' };
    else if (reason === 'aborted') result = { status: 'stopped', reason: 'session-aborted' };
    else if (reason !== 'completed') result = { status: 'failed', reason: ['error', 'blocked', 'max-tokens'].includes(reason) ? reason : 'unknown' };
    else if (optionalReply && candidate?.text === '[[NEST_SKIP]]') result = { status:'skipped', reason:'member-passed', turn, inputSeq };
    else if (!candidate) result = { status:'failed', reason:reasoningOnly && !usedTool && !sawText ? 'reasoning-only' : 'no-final-text' };
    else result = { status: 'replied', turn, inputSeq, outputSeq: candidate.seq, text: candidate.text, truncated: candidate.truncated };
    candidate = null;
    return result;
  }
  return { observe, state };
}
