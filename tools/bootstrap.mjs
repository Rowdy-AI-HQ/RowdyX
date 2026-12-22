// RowdyX bootstrap: writes the original terminal coding agent, desktop app,
// remote server, tests, CI and release workflows. Run: node tools/bootstrap.mjs
import {mkdirSync,writeFileSync,readdirSync,statSync} from 'node:fs';
import {dirname,join} from 'node:path';
let n=0;function w(p,c){mkdirSync(dirname(p),{recursive:true});writeFileSync(p,c.endsWith('\n')?c:c+'\n');n++;}
const J=v=>JSON.stringify(v,null,2);
w('package.json',J({name:'rowdyx',version:'0.1.0',description:'Original terminal coding agent powered by Rowdy models (APIv2/APIv3), with desktop app and safe remote server.',type:'module',license:'MIT',author:'Rowdy-AI-HQ',homepage:'https://github.com/Rowdy-AI-HQ/RowdyX',repository:{type:'git',url:'https://github.com/Rowdy-AI-HQ/RowdyX.git'},bin:{rowdyx:'./bin/rowdyx.js'},files:['bin','src','desktop','docs','README.md','LICENSE','CHANGELOG.md'],keywords:['rowdy','ai','cli','coding-agent','terminal','cloudflare','workers'],publishConfig:{access:'public'},main:'desktop/main.cjs',engines:{node:'>=18'},scripts:{start:'node bin/rowdyx.js',test:'node --test test/',serve:'node bin/rowdyx.js serve',desktop:'electron .','dist:win':'electron-builder --win nsis','dist:mac':'electron-builder --mac dmg','dist:linux':'electron-builder --linux AppImage'},devDependencies:{electron:'^33.2.1','electron-builder':'^25.1.8'},build:{appId:'com.rowdyai.rowdyx',productName:'RowdyX',files:['desktop/**','src/**','bin/**','package.json','README.md','LICENSE'],directories:{output:'dist'},win:{target:'nsis'},mac:{target:'dmg',category:'public.app-category.developer-tools'},linux:{target:'AppImage',category:'Development'}}}));
w('.gitignore','node_modules/\ndist/\n*.log\n.env\n.DS_Store\n');
w('bin/rowdyx.js',"#!/usr/bin/env node\nimport {main} from '../src/cli.js';\nmain(process.argv.slice(2)).catch(e=>{console.error('rowdyx: '+e.message);process.exitCode=1;});\n");
w('src/config.js',`
export const VERSION='0.1.0';
export const MODELS=[{id:'rowdy-1.0',label:'Rowdy 1.0',temperature:0.2,maxTokens:256},{id:'rowdy-1.5',label:'Rowdy 1.5',temperature:0.4,maxTokens:384},{id:'rowdy-2.0',label:'Rowdy 2.0',temperature:0.6,maxTokens:512},{id:'rowdy-2.5',label:'Rowdy 2.5',temperature:0.75,maxTokens:768},{id:'rowdy-3.0',label:'Rowdy 3.0',temperature:0.65,maxTokens:1024,default:true}];
export const DEFAULT_MODEL='rowdy-3.0';
export const BASES=['https://apiv3.areturns13.workers.dev','https://apiv2.areturns13.workers.dev'];
export function resolveModel(id){return MODELS.some(m=>m.id===id)?id:DEFAULT_MODEL;}
`);
w('src/api.js',`
import {BASES,resolveModel} from './config.js';
export function createApi(options={}){const bases=options.bases||BASES;const fetchImpl=options.fetchImpl||globalThis.fetch;
 async function post(path,body){let last;for(const base of bases){try{const r=await fetchImpl(base.replace(/\\/$/,'')+path,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)});const d=await r.json().catch(()=>({}));if(r.ok)return {...d,baseUrl:base};last=new Error(d.error||d.note||('HTTP '+r.status));if(r.status===400)throw last;}catch(e){last=e;}}throw last||new Error('Rowdy API unavailable');}
 return {bases,
  async chat(message,model){const d=await post('/chat',{message:String(message),model:resolveModel(model)});return {...d,reply:d.reply||d.text||'',model:d.model||resolveModel(model)};},
  async image(prompt,model){const d=await post('/image',{prompt:String(prompt).slice(0,1000),model:resolveModel(model)});if(!d.image||!String(d.image).startsWith('data:image/'))throw new Error('No real image returned; no fake image shown.');return {...d,label:d.label||'AI-generated image'};},
  async models(){for(const base of bases){try{const r=await fetchImpl(base.replace(/\\/$/,'')+'/models');if(r.ok)return r.json();}catch(e){}}throw new Error('Could not load /models');}};}
export const api=createApi();
`);
w('src/tools.js',`
import {readFileSync,writeFileSync,readdirSync,statSync,mkdirSync,existsSync} from 'node:fs';
import {resolve,relative,join,dirname,sep} from 'node:path';
export function safePath(root,target){const base=resolve(root||process.cwd());const full=resolve(base,String(target||'.'));const rel=relative(base,full);if(rel.startsWith('..'+sep)||rel==='..')throw new Error('Path escapes workspace: '+target);return full;}
export function readWorkspaceFile(root,target,maxChars=20000){const full=safePath(root,target);const text=readFileSync(full,'utf8');return {path:relative(resolve(root),full),text:text.slice(0,maxChars),truncated:text.length>maxChars,bytes:Buffer.byteLength(text)};}
export function listFiles(root,target='.',limit=200){const start=safePath(root,target);const out=[];function walk(dir){for(const name of readdirSync(dir)){if(name==='node_modules'||name==='.git')continue;const full=join(dir,name);const st=statSync(full);if(st.isDirectory())walk(full);else out.push(relative(resolve(root),full));if(out.length>=limit)return;}}walk(start);return out.slice(0,limit);}
export function searchFiles(root,query,limit=50){if(!String(query||'').trim())throw new Error('query_required');const hits=[];for(const file of listFiles(root,'.',1000)){try{const lines=readFileSync(safePath(root,file),'utf8').split('\\n');lines.forEach((line,i)=>{if(line.toLowerCase().includes(String(query).toLowerCase())&&hits.length<limit)hits.push({file,line:i+1,text:line.trim().slice(0,200)});});}catch(e){}}return hits;}
export function editFile(root,target,find,replace){if(!find)throw new Error('find_required');const full=safePath(root,target);const before=readFileSync(full,'utf8');if(!before.includes(find))throw new Error('Exact text not found in '+target);const after=before.replace(find,replace);writeFileSync(full,after);return {path:target,changed:true,bytesBefore:Buffer.byteLength(before),bytesAfter:Buffer.byteLength(after)};}
export function writeWorkspaceFile(root,target,content){const full=safePath(root,target);mkdirSync(dirname(full),{recursive:true});const existed=existsSync(full);writeFileSync(full,String(content));return {path:target,created:!existed,bytes:Buffer.byteLength(String(content))};}
`);
w('src/runner.js',`
import {exec} from 'node:child_process';
export const DANGEROUS=/\\b(rm\\s+-rf|mkfs|shutdown|reboot|format\\s+[a-z]:|del\\s+\\/[sq]|curl[^|]*\\|\\s*(sh|bash)|wget[^|]*\\|\\s*(sh|bash))\\b/i;
export function isDangerous(command){return DANGEROUS.test(String(command||''));}
export function runCommand(command,options={}){return new Promise((resolvePromise,reject)=>{if(!String(command||'').trim())return reject(new Error('command_required'));exec(String(command),{cwd:options.cwd||process.cwd(),timeout:options.timeoutMs||120000,maxBuffer:1024*1024*4},(error,stdout,stderr)=>{resolvePromise({command,code:error&&typeof error.code==='number'?error.code:0,stdout:String(stdout||''),stderr:String(stderr||'')});});});}
export async function runWithApproval(command,options={}){const approve=options.approve||(async()=>false);const danger=isDangerous(command);const ok=options.yes?true:await approve(command,danger);if(!ok)return {command,code:null,stdout:'',stderr:'',skipped:true,reason:'not_approved',dangerous:danger};const result=await runCommand(command,options);return {...result,dangerous:danger};}
`);
w('src/agent.js',`
import {api} from './api.js';
import {readWorkspaceFile,listFiles,searchFiles} from './tools.js';
import {resolveModel} from './config.js';
export function buildPrompt(task,context={}){const parts=['You are RowdyX, an original terminal coding agent. Help with this coding task. Be concrete: name files, give exact code or commands, and say what to verify. Never claim you ran something you did not run.','Task: '+task];if(context.files&&context.files.length)parts.push('Workspace files:\\n'+context.files.join('\\n'));if(context.fileText)parts.push('File '+context.filePath+':\\n'+context.fileText);if(context.hits&&context.hits.length)parts.push('Search hits:\\n'+context.hits.map(h=>h.file+':'+h.line+' '+h.text).join('\\n'));return parts.join('\\n\\n');}
export async function ask(task,options={}){const root=options.cwd||process.cwd();const context={files:listFiles(root,'.',80)};if(options.file){const f=readWorkspaceFile(root,options.file);context.filePath=f.path;context.fileText=f.text;}if(options.search)context.hits=searchFiles(root,options.search,20);const client=options.api||api;const model=resolveModel(options.model);const result=await client.chat(buildPrompt(task,context),model);return {...result,model:result.model||model,contextFiles:context.files.length};}
`);
w('src/server.js',`
import {createServer} from 'node:http';
import {execFile} from 'node:child_process';
import {timingSafeEqual} from 'node:crypto';
import {api} from './api.js';
import {resolveModel} from './config.js';
// Safe remote server: NO public unauthenticated shell. Arbitrary commands
// are never accepted. Only this allowlist runs, via execFile (no shell),
// and only with your ROWDYX_TOKEN unless you explicitly start demo mode,
// which is clearly labeled and still allowlist-only.
export const ALLOWLIST={pwd:['pwd',[]],whoami:['whoami',[]],date:['date',[]],hostname:['hostname',[]],ls:['ls',['-la']],'git-status':['git',['status','--short']],'node-version':['node',['--version']],'npm-version':['npm',['--version']],uptime:['uptime',[]]};
export const DEMO_COMMANDS=Object.keys(ALLOWLIST);
function tokenOk(given,expected){if(!expected||!given)return false;const a=Buffer.from(String(given));const b=Buffer.from(String(expected));return a.length===b.length&&timingSafeEqual(a,b);}
export function runAllowlisted(name,cwd){return new Promise((resolvePromise)=>{const entry=ALLOWLIST[name];if(!entry)return resolvePromise({ok:false,error:'command_not_allowlisted',allowlist:DEMO_COMMANDS});execFile(entry[0],entry[1],{cwd:cwd||process.cwd(),timeout:15000},(error,stdout,stderr)=>resolvePromise({ok:!error,command:name,code:error&&typeof error.code==='number'?error.code:0,stdout:String(stdout||''),stderr:String(stderr||'')}));});}
export function createRemoteServer(options={}){const token=options.token||process.env.ROWDYX_TOKEN||'';const demo=!!options.demo;const cwd=options.cwd||process.cwd();
 if(!demo&&!token)throw new Error('Refusing to start: set ROWDYX_TOKEN, or pass demo mode explicitly (allowlist-only, clearly labeled).');
 const server=createServer(async(req,res)=>{const send=(code,obj)=>{res.writeHead(code,{'content-type':'application/json','access-control-allow-origin':'*','access-control-allow-headers':'content-type,x-rowdyx-token,authorization','access-control-allow-methods':'GET,POST,OPTIONS'});res.end(JSON.stringify(obj));};
  if(req.method==='OPTIONS')return send(200,{ok:true});
  const url=new URL(req.url,'http://localhost');
  if(url.pathname==='/health')return send(200,{ok:true,service:'RowdyX remote',demo,authRequired:!demo,allowlist:DEMO_COMMANDS,note:demo?'DEMO MODE: allowlist commands only, no shell.':'Token required. Allowlist commands only, no shell.'});
  const given=req.headers['x-rowdyx-token']||String(req.headers.authorization||'').replace(/^Bearer\\s+/i,'');
  if(!demo&&!tokenOk(given,token))return send(401,{ok:false,error:'unauthorized',note:'Send your own ROWDYX_TOKEN as x-rowdyx-token. No public unauthenticated shell.'});
  let body='';for await(const chunk of req)body+=chunk;let data={};try{data=body?JSON.parse(body):{};}catch(e){return send(400,{ok:false,error:'invalid_json'});}
  if(url.pathname==='/exec'&&req.method==='POST'){const result=await runAllowlisted(String(data.command||''),cwd);return send(result.ok?200:400,{...result,demo});}
  if(url.pathname==='/ask'&&req.method==='POST'){try{const r=await (options.api||api).chat(String(data.message||''),resolveModel(data.model));return send(200,{ok:true,reply:r.reply,model:r.model,baseModel:r.baseModel||''});}catch(e){return send(502,{ok:false,error:e.message});}}
  return send(404,{ok:false,error:'not_found',routes:['GET /health','POST /exec {command: allowlist name}','POST /ask {message, model}']});});
 return server;}
export function startRemoteServer(options={}){const port=options.port||process.env.PORT||8787;const server=createRemoteServer(options);return new Promise(resolvePromise=>server.listen(port,()=>resolvePromise({server,port,url:'http://localhost:'+port})));}
`);
w('src/cli.js',`
import {createInterface} from 'node:readline/promises';
import {MODELS,DEFAULT_MODEL,VERSION,resolveModel} from './config.js';
import {api} from './api.js';
import {ask} from './agent.js';
import {readWorkspaceFile,listFiles,searchFiles,editFile,writeWorkspaceFile} from './tools.js';
import {runWithApproval} from './runner.js';
import {startRemoteServer,DEMO_COMMANDS} from './server.js'; import {wranglerCommand,wranglerToml,WRANGLER_COMMANDS} from './cloudflare.js';
export function parseArgs(argv){const out={command:'chat',args:[],model:DEFAULT_MODEL,yes:false,demo:false};const rest=[...argv];
 for(let i=0;i<rest.length;i++){const a=rest[i];if(a==='--model')out.model=resolveModel(rest[++i]);else if(a.startsWith('--model='))out.model=resolveModel(a.slice(8));else if(a==='--yes'||a==='-y')out.yes=true;else if(a==='--demo')out.demo=true;else if(a==='--file')out.file=rest[++i];else if(a==='--search')out.search=rest[++i];else if(a==='--port')out.port=Number(rest[++i]);else if(a==='--help'||a==='-h')out.command='help';else if(a==='--version'||a==='-v')out.command='version';else out.args.push(a);}
 if(out.args.length&&['ask','chat','models','read','list','search','edit','write','run','serve','image','cf','cloudflare','doctor','init','help','version'].includes(out.args[0]))out.command=out.args.shift();
 else if(out.args.length)out.command='ask';
 return out;}
export const HELP=['RowdyX '+VERSION+' — original terminal coding agent (Rowdy models, default rowdy-3.0 highest/best)','',
 '  rowdyx                         interactive chat in your terminal',
 '  rowdyx "fix the failing test"  ask with workspace context',
 '  rowdyx ask "explain this" --file src/app.js --model rowdy-3.0',
 '  rowdyx models                  list Rowdy 1.0-3.0',
 '  rowdyx read <file> | list [dir] | search <text>',
 '  rowdyx edit <file> <find> <replace>   exact-text edit inside workspace',
 '  rowdyx write <file> <text...>         write a file inside workspace',
 '  rowdyx run "npm test"          run a command (asks approval; --yes skips)',
 '  rowdyx image "a fox"           AI-generated image via APIv2 /image',
 '  rowdyx serve                   safe remote server (needs ROWDYX_TOKEN)',
 '  rowdyx serve --demo            demo allowlist server, clearly labeled',  '  rowdyx cf deploy|dev|tail|whoami|login|pages-deploy   Cloudflare Wrangler (approval)',  '  rowdyx init [name]             write wrangler.toml with Workers AI binding',  '  rowdyx doctor                  versions, models, Cloudflare/npm info',''].join('\\n');
async function approve(command,danger){const rl=createInterface({input:process.stdin,output:process.stdout});const answer=await rl.question((danger?'WARNING dangerous command: ':'Run command: ')+command+'\\nApprove? [y/N] ');rl.close();return /^y(es)?$/i.test(answer.trim());}
export async function main(argv,io={}){const log=io.log||console.log;const opts=parseArgs(argv);const cwd=io.cwd||process.cwd();
 if(opts.command==='help')return log(HELP);
 if(opts.command==='version')return log('rowdyx '+VERSION);
 if(opts.command==='models'){for(const m of MODELS)log(m.id+'  '+m.label+(m.default?'  (highest/best, default)':'')+'  temp '+m.temperature+'  maxTokens '+m.maxTokens);return;}
 if(opts.command==='read'){const f=readWorkspaceFile(cwd,opts.args[0]);return log(f.text);}
 if(opts.command==='list')return log(listFiles(cwd,opts.args[0]||'.').join('\\n'));
 if(opts.command==='search'){for(const h of searchFiles(cwd,opts.args.join(' ')))log(h.file+':'+h.line+' '+h.text);return;}
 if(opts.command==='edit'){const r=editFile(cwd,opts.args[0],opts.args[1],opts.args[2]||'');return log('Edited '+r.path+' ('+r.bytesBefore+' -> '+r.bytesAfter+' bytes)');}
 if(opts.command==='write'){const r=writeWorkspaceFile(cwd,opts.args[0],opts.args.slice(1).join(' '));return log((r.created?'Created ':'Wrote ')+r.path+' ('+r.bytes+' bytes)');}
 if(opts.command==='run'){const result=await runWithApproval(opts.args.join(' '),{cwd,yes:opts.yes,approve});if(result.skipped)return log('Not run (not approved).');if(result.stdout)log(result.stdout.trimEnd());if(result.stderr)log(result.stderr.trimEnd());log('[exit '+result.code+']');process.exitCode=result.code||0;return;}
 if(opts.command==='image'){const r=await api.image(opts.args.join(' '),opts.model);return log(r.label+' via '+(r.baseModel||'Workers AI')+' ('+r.model+')\\n'+r.image.slice(0,80)+'...');}
 if(opts.command==='cf'||opts.command==='cloudflare'){const cmd=wranglerCommand(opts.args[0]||'whoami',opts.args.slice(1));const result=await runWithApproval(cmd,{cwd,yes:opts.yes,approve});if(result.skipped)return log('Not run (not approved).');if(result.stdout)log(result.stdout.trimEnd());if(result.stderr)log(result.stderr.trimEnd());log('[exit '+result.code+']');process.exitCode=result.code||0;return;}  if(opts.command==='doctor'){log('RowdyX '+VERSION+' model '+opts.model);log('Node '+process.version);log('Cloudflare commands: '+Object.keys(WRANGLER_COMMANDS).join(', '));log('npm: npx rowdyx --help | npm i -g rowdyx');return;}  if(opts.command==='init'){const r=writeWorkspaceFile(cwd,'wrangler.toml',wranglerToml(opts.args[0]||'rowdyx-worker'));return log('Wrote '+r.path+' with Workers AI binding. Next: rowdyx cf deploy');}  if(opts.command==='serve'){const started=await startRemoteServer({port:opts.port,demo:opts.demo,cwd});log('RowdyX remote listening on '+started.url+(opts.demo?' (DEMO allowlist only: '+DEMO_COMMANDS.join(', ')+')':' (token required, allowlist only)'));return started;}
 if(opts.command==='ask'){const r=await ask(opts.args.join(' '),{cwd,model:opts.model,file:opts.file,search:opts.search});log(r.reply);log('['+r.model+(r.baseModel?' via '+r.baseModel:'')+']');return r;}
 const rl=createInterface({input:process.stdin,output:process.stdout});log('RowdyX '+VERSION+' ('+opts.model+'). Type a task, /models, /run <command>, or /exit.');
 while(true){const line=(await rl.question('rowdyx> ')).trim();if(!line)continue;if(line==='/exit'||line==='/quit')break;if(line==='/models'){for(const m of MODELS)log(m.id+' '+m.label);continue;}if(line.startsWith('/run ')){const result=await runWithApproval(line.slice(5),{cwd,yes:opts.yes,approve});log(result.skipped?'Not run.':(result.stdout||result.stderr||'[exit '+result.code+']'));continue;}const r=await ask(line,{cwd,model:opts.model});log(r.reply);log('['+r.model+']');}
 rl.close();}
`);
w('desktop/main.cjs',`
const {app,BrowserWindow,shell}=require('electron');
const path=require('node:path');
function createWindow(){const win=new BrowserWindow({width:1100,height:760,title:'RowdyX',backgroundColor:'#0b0f14',webPreferences:{preload:path.join(__dirname,'preload.cjs'),contextIsolation:true,nodeIntegration:false,sandbox:true}});win.loadFile(path.join(__dirname,'renderer','index.html'));win.webContents.setWindowOpenHandler(({url})=>{shell.openExternal(url);return {action:'deny'};});return win;}
app.whenReady().then(()=>{createWindow();app.on('activate',()=>{if(BrowserWindow.getAllWindows().length===0)createWindow();});});
app.on('window-all-closed',()=>{if(process.platform!=='darwin')app.quit();});
`);
w('desktop/preload.cjs',"const {contextBridge}=require('electron');\ncontextBridge.exposeInMainWorld('rowdyxDesktop',{platform:process.platform,versions:process.versions});\n");
w('desktop/renderer/index.html',`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>RowdyX</title><link rel="stylesheet" href="styles.css"></head><body>
<header><h1>RowdyX</h1><span>Terminal coding agent · Rowdy 3.0 highest/best (default)</span></header>
<main><section class="panel"><label>Model <select id="model"><option>rowdy-1.0</option><option>rowdy-1.5</option><option>rowdy-2.0</option><option>rowdy-2.5</option><option selected>rowdy-3.0</option></select></label>
<form id="askForm"><input id="prompt" placeholder="Ask RowdyX to explain, write or fix code" autocomplete="off"><button>Ask</button></form><pre id="out">Ready. Ask a coding question, or connect your own RowdyX server below.</pre></section>
<section class="panel"><h2>Linux server terminal / Remote</h2><p>Safe by design: no public unauthenticated shell. Connect <strong>your own</strong> RowdyX server (rowdyx serve) with your token. Only allowlist commands run. Demo mode is clearly labeled and allowlist-only.</p>
<label>Server URL <input id="server" placeholder="https://your-server.example:8787"></label><label>Token <input id="token" type="password" placeholder="your ROWDYX_TOKEN"></label>
<div class="row"><button id="health">Connect / health</button><select id="cmd"><option>pwd</option><option>whoami</option><option>date</option><option>hostname</option><option>ls</option><option>git-status</option><option>node-version</option><option>npm-version</option><option>uptime</option></select><button id="run">Run allowlist command</button></div><pre id="term">$ not connected</pre></section></main>
<script src="app.js"></script></body></html>
`);
w('desktop/renderer/styles.css','body{margin:0;font-family:system-ui;background:#0b0f14;color:#e6edf3}header{padding:18px 22px;border-bottom:1px solid #223}h1{margin:0;display:inline;margin-right:12px}main{display:grid;gap:16px;padding:18px}.panel{background:#111826;border:1px solid #223;border-radius:16px;padding:16px}input,select,button{padding:10px;border-radius:999px;border:1px solid #345;background:#0b0f14;color:#e6edf3}button{background:#1f6feb;color:white;cursor:pointer}form,.row{display:flex;gap:8px;flex-wrap:wrap;margin:12px 0}form input{flex:1;min-width:260px}pre{white-space:pre-wrap;background:#05080c;border-radius:12px;padding:14px;min-height:90px}label{display:grid;gap:6px;margin:8px 0}\n');
w('desktop/renderer/app.js',`
const $=id=>document.getElementById(id);
const bases=['https://apiv3.areturns13.workers.dev','https://apiv2.areturns13.workers.dev'];
$('askForm').onsubmit=async e=>{e.preventDefault();const prompt=$('prompt').value.trim();if(!prompt)return;$('out').textContent='Thinking with '+$('model').value+'...';let last;for(const base of bases){try{const r=await fetch(base+'/chat',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({message:prompt,model:$('model').value})});const d=await r.json();if(r.ok){$('out').textContent=(d.reply||d.text||'')+'\\n['+(d.model||$('model').value)+']';return;}last=new Error(d.error||r.status);}catch(err){last=err;}}$('out').textContent='Failed: '+last.message;};
function serverBase(){return $('server').value.trim().replace(/\\/$/,'');}
$('health').onclick=async()=>{try{const r=await fetch(serverBase()+'/health');$('term').textContent=JSON.stringify(await r.json(),null,2);}catch(e){$('term').textContent='Connect failed: '+e.message+'\\nStart your server: ROWDYX_TOKEN=your-secret rowdyx serve';}};
$('run').onclick=async()=>{try{const r=await fetch(serverBase()+'/exec',{method:'POST',headers:{'content-type':'application/json','x-rowdyx-token':$('token').value},body:JSON.stringify({command:$('cmd').value})});const d=await r.json();$('term').textContent='$ '+$('cmd').value+'\\n'+(d.stdout||d.stderr||JSON.stringify(d,null,2));}catch(e){$('term').textContent='Run failed: '+e.message;}};
`);
w('test/tools.test.js',`
import test from 'node:test';import assert from 'node:assert/strict';import {mkdtempSync,writeFileSync} from 'node:fs';import {tmpdir} from 'node:os';import {join} from 'node:path';
import {safePath,readWorkspaceFile,searchFiles,editFile,writeWorkspaceFile,listFiles} from '../src/tools.js';
test('tools stay inside workspace and edit/search work',()=>{const root=mkdtempSync(join(tmpdir(),'rowdyx-'));writeFileSync(join(root,'a.txt'),'hello rowdy\\nsecond line\\n');assert.throws(()=>safePath(root,'../escape.txt'),/escapes/);assert.match(readWorkspaceFile(root,'a.txt').text,/hello/);assert.equal(searchFiles(root,'rowdy')[0].line,1);editFile(root,'a.txt','hello','hi');assert.match(readWorkspaceFile(root,'a.txt').text,/hi rowdy/);writeWorkspaceFile(root,'sub/b.txt','new');assert.ok(listFiles(root).includes(join('sub','b.txt')));});
`);
w('test/runner.test.js',`
import test from 'node:test';import assert from 'node:assert/strict';
import {isDangerous,runWithApproval} from '../src/runner.js';
test('commands need approval',async()=>{assert.equal(isDangerous('rm -rf /'),true);const skipped=await runWithApproval('echo hi',{approve:async()=>false});assert.equal(skipped.skipped,true);const ran=await runWithApproval('echo rowdyx-ok',{yes:true});assert.match(ran.stdout,/rowdyx-ok/);assert.equal(ran.code,0);});
`);
w('test/api.test.js',`
import test from 'node:test';import assert from 'node:assert/strict';
import {createApi} from '../src/api.js';import {parseArgs} from '../src/cli.js';
test('api sends model, defaults 3.0 in cli',async()=>{let sent;const fetchImpl=async(u,i)=>{sent=JSON.parse(i.body);return {ok:true,json:async()=>({reply:'ok',model:sent.model,baseModel:'test'})};};const r=await createApi({fetchImpl,bases:['https://example.test']}).chat('hi','rowdy-2.0');assert.equal(sent.model,'rowdy-2.0');assert.equal(r.reply,'ok');assert.equal(parseArgs(['hello']).model,'rowdy-3.0');assert.equal(parseArgs(['run','npm','test']).command,'run');});
`);
w('test/server.test.js',`
import test from 'node:test';import assert from 'node:assert/strict';
import {createRemoteServer,runAllowlisted} from '../src/server.js';
async function withServer(options,fn){const server=createRemoteServer(options);await new Promise(r=>server.listen(0,r));try{return await fn('http://127.0.0.1:'+server.address().port);}finally{server.close();}}
test('remote refuses no-token, blocks unauthenticated and non-allowlist',async()=>{assert.throws(()=>createRemoteServer({token:''}),/Refusing/);await withServer({token:'secret'},async base=>{assert.equal((await fetch(base+'/health')).status,200);assert.equal((await fetch(base+'/exec',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({command:'pwd'})})).status,401);const bad=await fetch(base+'/exec',{method:'POST',headers:{'content-type':'application/json','x-rowdyx-token':'secret'},body:JSON.stringify({command:'rm -rf /'})});assert.equal(bad.status,400);const good=await fetch(base+'/exec',{method:'POST',headers:{'content-type':'application/json','x-rowdyx-token':'secret'},body:JSON.stringify({command:'pwd'})});assert.equal(good.status,200);assert.ok((await good.json()).stdout.length>0);});assert.equal((await runAllowlisted('nope')).ok,false);});
test('demo mode is labeled and allowlist-only',async()=>{await withServer({demo:true},async base=>{const health=await (await fetch(base+'/health')).json();assert.equal(health.demo,true);assert.match(health.note,/DEMO/);});});
`);
w('config/ecosystem.json',J({name:'RowdyX',role:'terminal coding agent + desktop app + safe remote server',defaultModel:'rowdy-3.0',apiFlow:'RowdyX -> APIv3 -> APIv2 -> Rowdy',repos:['Rowdy','Rowdy-Website','APIv30','APIv3','Rowdy-Cloudflare','APIv2','Card-a-Rowt','RowdyX'].map(r=>({name:r,url:'https://github.com/Rowdy-AI-HQ/'+r})),health:'https://apiv2.areturns13.workers.dev/health'}));
w('examples/ask.mjs',"import {ask} from '../src/agent.js';\nconst r=await ask(process.argv.slice(2).join(' ')||'Explain this workspace in 3 bullets');\nconsole.log(r.reply);console.log('['+r.model+']');\n");
w('docs/SECURITY.md','# Security\n\n- Commands from the CLI ask approval first unless you pass --yes. Dangerous patterns get a warning.\n- File tools refuse paths outside the workspace.\n- The remote server never accepts arbitrary shell commands. Only allowlist names run, via execFile without a shell.\n- Remote requires your own ROWDYX_TOKEN. Demo mode must be started explicitly, is labeled DEMO, and is still allowlist-only.\n- Never expose a public unauthenticated shell. Put your server behind HTTPS/a tunnel you control and keep the token secret.\n');
w('docs/REMOTE.md','# Remote / Linux server terminal\n\nOn your own Linux server:\n\n    git clone https://github.com/Rowdy-AI-HQ/RowdyX.git\n    cd RowdyX && npm link\n    ROWDYX_TOKEN=choose-a-long-secret rowdyx serve --port 8787\n\nThen in palmAi tap the dark Remote pill, or open the RowdyX desktop app, enter your server URL and token, connect, and run allowlist commands (pwd, whoami, date, hostname, ls, git-status, node-version, npm-version, uptime). Demo: rowdyx serve --demo (labeled, allowlist-only).\n');
w('docs/DESKTOP.md','# Desktop app\n\nElectron app in desktop/ (main, preload, renderer). Run locally: npm install && npm run desktop. Release builds: npm run dist:win (Windows .exe NSIS), npm run dist:mac (macOS .dmg), npm run dist:linux (Linux AppImage). GitHub release workflow builds all three on tag v* or manual dispatch.\n');
w('install.sh','#!/usr/bin/env sh\nset -eu\ngit clone https://github.com/Rowdy-AI-HQ/RowdyX.git "${ROWDYX_DIR:-$HOME/RowdyX}"\ncd "${ROWDYX_DIR:-$HOME/RowdyX}"\nnpm link\necho "Installed. Run: rowdyx --help"\n');
w('CHANGELOG.md','# Changelog\n\n## 0.1.0\n- Terminal CLI: ask/chat with Rowdy models (3.0 default), read/list/search/edit/write files, approval-gated commands, image generation.\n- Safe remote server: token auth, allowlist-only, labeled demo mode.\n- Electron desktop app and Windows/Mac/Linux release workflow.\n');
w('.github/workflows/ci.yml','name: ci\non:\n  push:\n  pull_request:\njobs:\n  test:\n    runs-on: ubuntu-latest\n    steps:\n      - uses: actions/checkout@v4\n      - uses: actions/setup-node@v4\n        with:\n          node-version: 20\n      - run: node --test test/\n      - run: node bin/rowdyx.js --help\n      - run: node bin/rowdyx.js models\n');
w('.github/workflows/release.yml','name: release\non:\n  push:\n    tags: ["v*"]\n  workflow_dispatch:\npermissions:\n  contents: write\njobs:\n  build:\n    strategy:\n      matrix:\n        include:\n          - os: windows-latest\n            script: dist:win\n          - os: macos-latest\n            script: dist:mac\n          - os: ubuntu-latest\n            script: dist:linux\n    runs-on: ${{ matrix.os }}\n    steps:\n      - uses: actions/checkout@v4\n      - uses: actions/setup-node@v4\n        with:\n          node-version: 20\n      - run: npm install\n      - run: npm test\n      - run: npm run ${{ matrix.script }}\n      - uses: actions/upload-artifact@v4\n        with:\n          name: rowdyx-${{ matrix.os }}\n          path: dist/*\n  release:\n    needs: build\n    runs-on: ubuntu-latest\n    steps:\n      - uses: actions/checkout@v4\n      - uses: actions/download-artifact@v4\n        with:\n          path: artifacts\n      - name: Create GitHub release\n        env:\n          GH_TOKEN: ${{ github.token }}\n        run: |\n          TAG="${GITHUB_REF_NAME:-v0.1.0}"\n          if [ "$TAG" = "main" ]; then TAG="v0.1.0"; fi\n          gh release create "$TAG" artifacts/**/* --title "RowdyX $TAG" --notes "RowdyX terminal coding agent + desktop app (Windows exe, macOS dmg, Linux AppImage). Rowdy 3.0 highest/best default." || gh release upload "$TAG" artifacts/**/* --clobber\n');
w('README.md',`# RowdyX

Original terminal coding agent powered by Rowdy models, plus a desktop
app and a safe remote server. Like a coding agent in your computer
terminal: ask questions with workspace context, read/search/edit files,
and run commands with your approval.

Rowdy 3.0 is the highest/best model and the default. Models rowdy-1.0,
1.5, 2.0, 2.5 and 3.0 honestly share the same base Workers AI; they
differ by system prompt, temperature and max tokens. API flow:
RowdyX -> APIv3 -> APIv2 -> Rowdy. No keys needed in the client.

## Install

Requires Node.js 18+.

    git clone https://github.com/Rowdy-AI-HQ/RowdyX.git
    cd RowdyX
    npm link
    rowdyx --help

Or download the desktop app from Releases (Windows .exe, macOS .dmg,
Linux AppImage).

## Terminal use

    rowdyx                              interactive chat
    rowdyx "fix the failing test"       ask with workspace context
    rowdyx ask "explain this" --file src/app.js --model rowdy-3.0
    rowdyx models                       list Rowdy 1.0-3.0
    rowdyx read README.md
    rowdyx search TODO
    rowdyx edit src/app.js "old text" "new text"
    rowdyx run "npm test"               asks approval first (--yes skips)
    rowdyx image "a fox in a forest"    AI-generated image via APIv2

## Desktop app

    npm install
    npm run desktop
    npm run dist:win    # Windows .exe
    npm run dist:mac    # macOS .dmg
    npm run dist:linux  # Linux AppImage

## Linux server terminal / Remote (safe)

No public unauthenticated shell, ever. Run the server on your own
machine with your own token:

    ROWDYX_TOKEN=choose-a-long-secret rowdyx serve --port 8787

Then tap the dark **Remote** pill in the palmAi sidebar (or use the
desktop app), enter your server URL and token, and run allowlist
commands only (pwd, whoami, date, hostname, ls, git-status,
node-version, npm-version, uptime). Demo mode
(\`rowdyx serve --demo\`) is clearly labeled and still allowlist-only.
See docs/REMOTE.md and docs/SECURITY.md.

## Folders

bin/ CLI entry · src/ config, API client, file tools, approval runner,
agent, safe remote server, CLI · desktop/ Electron main/preload/renderer
· test/ node:test suite · docs/ security, remote, desktop · examples/
· config/ecosystem.json links the Rowdy repos · tools/bootstrap.mjs
regenerates this scaffold.

## Tests and releases

    npm test

CI runs tests on every push/PR. Pushing a v* tag (or dispatching the
release workflow) builds Windows/macOS/Linux desktop apps and creates
a GitHub release. MIT licensed; see LICENSE.
`);
w('src/cloudflare.js',"export const WRANGLER_COMMANDS={deploy:'npx wrangler deploy',dev:'npx wrangler dev',tail:'npx wrangler tail',whoami:'npx wrangler whoami',login:'npx wrangler login','pages-deploy':'npx wrangler pages deploy .','kv-list':'npx wrangler kv namespace list','d1-list':'npx wrangler d1 list','r2-list':'npx wrangler r2 bucket list'};
export function wranglerCommand(name,args=[]){const base=WRANGLER_COMMANDS[name];if(!base)throw new Error('unknown_cloudflare_command: '+name+' (valid: '+Object.keys(WRANGLER_COMMANDS).join(', ')+')');const clean=args.map(a=>String(a).replace(/[^A-Za-z0-9_@%+=:,./-]/g,''));return base+(clean.length?' '+clean.join(' '):'');}
export function wranglerToml(name='rowdyx-worker'){return 'name = \"'+name+'\"\nmain = \"src/index.js\"\ncompatibility_date = \"2026-12-22\"\n\n# Workers AI binding (Rowdy APIv2 uses the same pattern)\n[ai]\nbinding = \"AI\"\n';}
"); w('test/cloudflare.test.js',"import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
import {wranglerCommand,wranglerToml} from '../src/cloudflare.js';
test('cloudflare commands + npm package',()=>{assert.equal(wranglerCommand('deploy'),'npx wrangler deploy');assert.match(wranglerCommand('tail',['--format','json']),/wrangler tail/);assert.throws(()=>wranglerCommand('nope'),/unknown_cloudflare/);assert.match(wranglerToml(),/binding = \"AI\"/);const pkg=JSON.parse(readFileSync(new URL('../package.json',import.meta.url),'utf8'));assert.equal(pkg.bin.rowdyx,'./bin/rowdyx.js');assert.equal(pkg.publishConfig.access,'public');assert.ok(pkg.files.includes('bin'));});
"); w('docs/NPM.md','# npm

Install: npm i -g rowdyx, or run without installing: npx rowdyx --help. From source: npm link. Publish-ready package.json (bin, files, publishConfig public). Verify before publishing: npm pack --dry-run and npm test. Do not publish without an npm token and approval: npm publish --access public.
'); w('docs/CLOUDFLARE.md','# Cloudflare

RowdyX wraps Wrangler with approval: rowdyx cf whoami | login | dev | deploy | tail | pages-deploy | kv-list | d1-list | r2-list. rowdyx init writes wrangler.toml with a Workers AI binding. API flow: RowdyX -> APIv3 gateway -> APIv2 -> Rowdy, all Cloudflare Workers. Secrets stay in Wrangler/Cloudflare, never in source.
'); w('wrangler.toml.example','name = "rowdyx-worker"
main = "src/index.js"
compatibility_date = "2026-12-22"

[ai]
binding = "AI"
'); function count(p){let t=0;for(const e of readdirSync(p)){if(e==='node_modules'||e==='.git')continue;const f=join(p,e);t+=statSync(f).isDirectory()?count(f):1;}return t;}
console.log('RowdyX bootstrap wrote '+n+' files; repo files (excluding .git): '+count('.'));
