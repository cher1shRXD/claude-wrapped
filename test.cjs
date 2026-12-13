const a=require('node:assert'),s=require('./stats.js');
const at=(m,d,h)=>new Date(2026,m,d,h).getTime();
const r=s.analyze(s.parseHistory([
 {display:'이거 해줘',timestamp:at(0,1,9),project:'/a/x'},{display:'ㄱㄱ',timestamp:at(0,2,9),project:'/a/x'},
 {display:'/clear',timestamp:at(0,3,9)},{display:'아니면 이거',timestamp:at(11,31,23),project:'C:\\w\\y'},
 {display:'작년',timestamp:new Date(2025,5,1).getTime()}].map(x=>JSON.stringify(x)).join('\n')+'\n깨진줄{'));
const S=r.stats;a.equal(S.n,3);a.equal(S.ad,3);a.equal(S.st,2);a.equal(S.l,364);a.equal(S.p,2);a.equal(r.project,'x');
a.ok(!S.ph.some(p=>s.PHRASES[p[0]][0]==='아니'));S.nm='테스트';a.deepEqual(s.decode(s.encode(S)),S);
a.deepEqual(S.tl,[3,0,0,0,0,0]);
const mix=s.analyze(s.parseHistory(['{"text":"에러","ts":1780000000}','{"display":"hi","timestamp":1780000000000,"workspace":"/w"}',JSON.stringify({tool:'cursor',display:'error '.repeat(400),timestamp:at(2,1,1)}),JSON.stringify({tool:'cursor',display:'옛날',timestamp:new Date(2025,5,1).getTime()})].join('\n')));
a.deepEqual(mix.stats.tl,[0,1,1,1,0,0]);a.deepEqual(mix.years,[2025,2026]);a.equal(mix.stats.lg,2);a.equal(mix.stats.ph[0][1],1);
a.equal(s.decode('garbage'),null);a.equal(s.analyze([]),null);a.equal(s.similarity(S,S),100);
const D=s.analyze(s.demo()).stats;a.deepEqual(s.decode(s.encode(D)),D);console.log('ok',s.encode(D).length);

const g=s.parseHistory('[\n  {"sessionId":"a","type":"user","message":"안녕","timestamp":"2026-02-01T00:00:00Z"}\n][\n  {"sessionId":"b","type":"user","message":"ㄱㄱ","timestamp":"2026-02-02T00:00:00Z"}\n]{"display":"x","timestamp":1780000000000}');
a.deepEqual(g.map(r=>r.tool),['gemini','gemini','claude']);a.equal(s.merge(g,g).length,3);
a.equal(s.parseHistory('{"type":"session_meta","payload":{"id":"q","cwd":"/p"}}\n{"timestamp":"2026-02-02T00:00:00Z","type":"event_msg","payload":{"type":"item_completed","item":{"type":"UserMessage","content":[{"text":"# ctx\\n## My request:\\n해줘"}]}}}\n{"session_id":"q","ts":1,"text":"dup"}')[0].display,'해줘');
for(const[k,v]of Object.entries({'copilot/claude-sonnet-4.5':'Sonnet 4.5','claude-4.5-sonnet-thinking':'Sonnet 4.5','claude-opus-5-5':'Opus 5.5','claude-sonnet-4-20250514':'Sonnet 4','claude-4-sonnet':'Sonnet 4','gpt-6.1-sol':'GPT-6.1 Sol','gemini-3-flash-preview':'Gemini 3 Flash','default':null,'acme-internal':null}))a.equal(s.modelName(k),v,k);
console.log('ok all');
