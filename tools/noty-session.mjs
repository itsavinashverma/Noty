// Dependency-free application-logic tests. Real Milkdown/Win32 behavior is
// covered by tools/e2e.mjs on Windows, not by this mocked editor.
import vm from "node:vm";
import fs from "node:fs/promises";
import path from "node:path";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../web/src");
let saved, calls = [], failWrite = false, mounts = 0;
const files = new Map([["C:\\notes\\saved.md", { text: "# Disk", mtime: 100, encoding: "utf-8", eol: "lf" }]]);
const initial = { tabs: [
  { path: null, text: "", dirty: false },
  { path: null, text: "# Python Programming\n\nDraft", dirty: true },
  { path: "C:\\notes\\saved.md", dirty: true, text: "# Unsaved change", mtime: 100 },
  { path: "C:\\notes\\missing.md", dirty: true, text: "# Recovered missing file" },
], active: 1, folder: null };
class Element {
  constructor() { this.children = []; this.classList = { add(){}, remove(){}, toggle(){} }; this.style = {}; this.scrollTop=0; this.hidden=false; }
  append(...x) { this.children.push(...x); }
  replaceChildren(...x) { this.children = x; }
  addEventListener() {}
  setAttribute(k,v) { this[k]=v; }
  querySelectorAll() { return []; }
  remove() {}
}
const nodes = new Map(), storage = new Map();
const document = { body: new Element(), documentElement: new Element(),
  createElement:()=>new Element(), createTextNode:v=>v,
  getElementById:id=>{ if(!nodes.has(id)) nodes.set(id,new Element());return nodes.get(id); } };
const context = vm.createContext({ document, Node: Element, console,
  localStorage: { getItem:k=>storage.get(k)||null, setItem:(k,v)=>storage.set(k,v) },
  clearTimeout, setTimeout:(f,n)=>{const t=setTimeout(f,n); t.unref();return t;},
  requestAnimationFrame:f=>f(), navigator:{language:"en-US"} });
context.window = context;
const host = {
  async call(t, args={}) {
    calls.push(t);
    if(t==="loadSession") return { text: JSON.stringify(initial) };
    if(t==="saveSession") { if(failWrite)return {error:"disk full"}; saved=JSON.parse(args.text);return {ok:true}; }
    if(t==="readFile") return files.get(args.path)||{error:"not found"};
    if(t==="writeFile") { files.set(args.path,{text:args.text,mtime:101,encoding:args.encoding,eol:args.eol});return {mtime:101}; }
    if(t==="saveDialog") return {path:"C:\\notes\\Python.md"};
    return {ok:true};
  }
};
function editor(root, text, opts) {
  mounts++;
  let value=text, clean=text;
  return {
    getMarkdown:()=>value,isDirty:()=>value!==clean,markClean:()=>{clean=value;},
    setMarkdown:(s,keep)=>{value=s;if(!keep)clean=s;opts.onChange?.();},
    focus(){},destroy(){},outline(){return [];}
  };
}
const stubs={
  "host.js":host,
  "editor.js":{createWysiwyg:async(...args)=>editor(...args),createSource:editor},
  "i18n.js":{t:(x,...args)=>x.replace(/\{(\d+)\}/g,(_,i)=>args[i]??_),getLocale:()=>"en-US"},
};
const modules = new Map();
async function load(file) {
  if(modules.has(file)) return modules.get(file);
  const stub=stubs[path.basename(file)];
  const mod=stub?new vm.SyntheticModule(Object.keys(stub),function(){for(const [k,v] of Object.entries(stub))this.setExport(k,v);},{context,identifier:file}):
    new vm.SourceTextModule(await fs.readFile(file,"utf8"),{context,identifier:file});
  modules.set(file,mod);
  return mod;
}
const appMod=await load(path.join(root,"app.js"));
await appMod.link((specifier,ref)=>load(path.resolve(path.dirname(ref.identifier),specifier)));
await appMod.evaluate();
const {app,restoreSession,activate,requestQuit,newDoc,closeDoc,saveDoc,saveSession}=appMod.namespace;
app.info={dataDir:"C:\\Noty",documents:"C:\\notes"};
assert.equal(await restoreSession(),true);
assert.equal(app.docs.length,4,"blank and missing-file drafts are retained");
assert.equal(mounts,1,"only active restored tab mounts");
assert.equal(app.active.title,"Python");
assert.equal(app.docs[0].fullText(),"");
assert.equal(app.docs[2].fullText(),"# Unsaved change");
assert.equal(app.docs[2].isDirty(),true);
assert.equal(app.docs[3].path,null,"missing file restored as untitled draft");
assert.equal(app.docs[3].fullText(),"# Recovered missing file");
await activate(app.docs[0]);
assert.equal(mounts,2,"background editor is created on demand");
await activate(app.docs[1]);
assert.equal(mounts,2,"switching back retains the editor");
await app.docs[0].suspend();
assert.equal(app.docs[0].editor,null,"untouched inactive editor can be released");
await activate(app.docs[0]);
assert.equal(mounts,3);
await activate(app.docs[1]);
await saveDoc(app.active);
assert.equal(app.active.title,"Python.md");
await requestQuit();
assert.equal(calls.at(-1),"quit");
assert.equal(saved.tabs.length,4);
assert.equal(saved.tabs[0].text,"");
assert.equal(saved.tabs[2].text,"# Unsaved change");
const draft=await newDoc("# Functions\n\nUnsaved");
assert.equal(draft.title,"Functions");
await closeDoc(draft,{force:true});
const newDraft=await newDoc("# Persistent");
failWrite=true;
await requestQuit();
assert.equal(calls.at(-1),"closeCanceled","failed recovery write must not close the window");
assert.equal(newDraft.fullText(),"# Persistent");
failWrite=false;
await requestQuit();
assert.equal(calls.at(-1),"quit");
assert.equal(saved.tabs.at(-1).text,"# Persistent");
saveSession.cancel();
console.log("PASS: lazy mounting, draft titles, blank/recovered tabs, saved titles, explicit discard, ordered close and failed-write protection");
