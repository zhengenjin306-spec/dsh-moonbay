// Inserted inside Codex subscription's module. No network or disk I/O.
const nestMeterRows = [];
const nestMeterSeen = new Map();
const nestMeterKey = Symbol.for('dsh.nest.codex.meter.v1');
globalThis[nestMeterKey] = () => nestMeterRows.map(row=>({...row}));
function nestMeter(body, bytes, transport, sessionId) {
  try {
    if(!Number.isSafeInteger(bytes)||bytes<0)return;
    const row={at:Date.now(),bytes,transport,images:0,imageBytes:0,repeat:0,repeatBytes:0,tools:0,system:0,parsed:false};
    nestMeterRows.unshift(row);nestMeterRows.length=Math.min(100,nestMeterRows.length);
    if(bytes>32*1024*1024 || !(typeof body==='string'||body instanceof Uint8Array))return;
    const text=typeof body==='string'?body:Buffer.from(body.buffer,body.byteOffset,body.byteLength).toString('utf8');
    if(!text.trimStart().startsWith('{'))return;
    const request=JSON.parse(text), size=v=>Buffer.byteLength(JSON.stringify(v));
    if(Array.isArray(request.tools))row.tools=size(request.tools);
    if(typeof request.instructions==='string')row.system=size(request.instructions);
    const crypto=process.getBuiltinModule('node:crypto');
    const found=new Set();
    for(const item of Array.isArray(request.input)?request.input:[]){
      for(const part of Array.isArray(item?.content)?item.content:[]){
        const uri=part?.image_url;
        if(part?.type!=='input_image'||typeof uri!=='string'||!uri.startsWith('data:image/'))continue;
        const length=Buffer.byteLength(uri);row.images++;row.imageBytes+=length;
        if(!sessionId)continue;
        const digest=crypto.createHash('sha256').update(String(sessionId)).update('\0').update(uri).digest('hex');
        if(nestMeterSeen.has(digest)){row.repeat++;row.repeatBytes+=length;}
        found.add(digest);
      }
    }
    for(const digest of found){nestMeterSeen.delete(digest);nestMeterSeen.set(digest,true);}
    while(nestMeterSeen.size>128)nestMeterSeen.delete(nestMeterSeen.keys().next().value);
    row.parsed=true;
  }catch{} // The observer must never change request behavior.
}
