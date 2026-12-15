import assert from 'node:assert/strict';
import {test} from 'node:test';
import {startView} from '../src/view/run.ts';

const settle = () => new Promise(resolve => setImmediate(resolve));

// Test the actual view actions without opening an account or a browser.
function fixture(guest = true) {
  const nodes = [];
  class Node extends EventTarget {
    isConnected = true;
    value = '';
    constructor(tag, className = '', text = '') {
      super();
      Object.assign(this, {tag, className, textContent: text, ownerDocument: doc});
      nodes.push(this);
    }
    setAttribute(name, value) { this[name] = value; }
    append(first) { if (this.tag === 'select' && !this.value) this.value = first.value; }
    prepend() {}
    replaceChildren() {}
    closest() { return null; }
    getBoundingClientRect() { return {left: 0, top: 0, width: 400, height: 400}; }
    getContext() { return new Proxy({}, {get: () => () => {}}); }
  }
  const doc = Object.assign(new EventTarget(), {createElement: tag => new Node(tag)});
  Object.assign(globalThis, {
    window: new EventTarget(),
    Option: class { constructor(text, value) { this.value = value; } },
    ResizeObserver: class { observe() {} disconnect() {} },
    requestAnimationFrame: () => 1,
    cancelAnimationFrame: () => {},
  });
  const controller = new AbortController();
  let session = {public: {kind: guest ? 'anonymous' : 'registered'}};
  const owner = guest ? 'temporary-user' : 'signed-user';
  const mode = guest ? 'temporary' : 'mirror';
  const saved = new Map();
  let version = 0;
  const io = {
    async read(name) {
      if (!saved.has(name)) throw Error('File not found.');
      return saved.get(name);
    },
    async write(name, text, expected) {
      assert.equal(expected, saved.get(name)?.version ?? null);
      const record = {version:String(++version), data:new TextEncoder().encode(text)};
      saved.set(name,record);
      return record;
    },
  };
  const context = {owner, storage:mode, valid:()=>true, path:p=>p, name:n=>n, files:io};
  const calls = [];
  const host = {
    signal:controller.signal, w:{}, session:()=>session,
    desktop:{render(){ calls.push('render'); }},
    ui:{make:(...args)=>new Node(...args), appInput:(label,value)=>Object.assign(new Node('input'),{label,value}), confirm:async()=>true},
    storage:{
      signedInSubject:()=>guest ? null : owner, workspaceOwner:()=>owner,
      workspaceMirrorContext:async()=>{ calls.push('temporary'); assert(guest); return context; },
      mirrorFileContext:async()=>{ calls.push('mirror'); if (guest) throw Error('Sign in to use your files.'); return context; },
      pickFile:async()=>'/Lesson.game.json', pickFolder:async()=>'/Games',
    },
  };
  const start=()=>startView(new Node('section'),controller.signal,host,()=>({
    postMessage(req) {
      if (req.fen.includes(' b ')) this.onmessage({data:{id:req.id,revision:req.revision,from:'a7',to:'a6'}});
    },
    terminate() {},
  }));
  const byClass = s => nodes.find(n=>n.className.split(' ').includes(s));
  const click = async text => {
    const buttons=nodes.filter(n=>n.tag==='button' && n.textContent===text);
    assert.equal(buttons.length,1,text);
    assert(!buttons[0].disabled);
    buttons[0].dispatchEvent(new Event('click'));
    await settle();
  };
  const tap = (file,rank) => byClass('chess-board').dispatchEvent(Object.assign(new Event('pointerdown'),{
    clientX:(file.charCodeAt(0)-97+0.5)*50,clientY:(8.5-rank)*50,
  }));
  return {host, saved, start, click, tap, calls, context, byClass, owner, mode,
    rotate:()=>{ session={public:{...session.public}}; },
    path:()=>nodes.find(n=>n.label==='Chess save path'),
    status:()=>byClass('chess-status').textContent,
    moves:()=>byClass('chess-history').textContent};
}

test('a fresh board accepts a first move immediately, with one Pause control', async t => {
  const f=fixture();
  const view=await f.start(); t.after(()=>view.dispose());
  f.tap('e',2); f.tap('e',5); assert.match(f.status(),/Illegal move/);
  f.tap('e',2); f.tap('e',4); assert.equal(f.moves(),'Moves: e4 a6');
  await f.click('Pause'); await f.click('Resume');
  assert.doesNotMatch(f.byClass('chess-guide').innerHTML,/pending|Rive/);
});

for (const guest of [true,false]) {
  test((guest?'temporary':'signed')+' saves, resets, reopens paused and resumes', async t => {
    const f=fixture(guest);
    const view=await f.start();t.after(()=>view.dispose());
    const save=guest?'Save to temporary files':'Save to My files';
    const open=guest?'Open temporary files':'Open from My files';
    f.tap('d',2); f.tap('d',4);
    f.path().value='/Lesson.txt';await f.click(save);
    assert.match(f.status(),/Use a \.game\.json/);assert.equal(f.saved.size,0);
    f.path().value='/Lesson.game.json';await f.click(save);
    assert.match(f.status(),guest?/Saved to temporary files in this tab/:/Saved to My files/);
    assert.equal(f.saved.size,1);
    assert.deepEqual(f.host.w.launchContext,{version:1,storage:f.mode,path:f.path().value,owner:f.owner});
    assert.equal(f.host.w.title,'Lesson.game.json — Chess Study');
    await f.click('New game');assert.equal(f.moves(),'Moves: —');
    assert.equal(f.host.w.launchContext,undefined);assert.equal(f.host.w.title,'Chess Study');
    await f.click(open);assert.match(f.status(),/Study loaded and paused/);
    assert.equal(f.moves(),'Moves: d4 a6');
    f.tap('e',2);f.tap('e',4);assert.equal(f.moves(),'Moves: d4 a6');
    await f.click('Resume');f.tap('e',2);f.tap('e',4);assert.match(f.moves(),/^Moves: d4 a6 e4/);
    assert(!f.calls.includes(guest?'mirror':'temporary'));
  });
}

test('no account fallback for guests, or write after a same-name session switch',async t=>{
  const f=fixture();
  const view=await f.start();t.after(()=>view.dispose());
  delete f.host.storage.workspaceMirrorContext;
  await f.click('Save to temporary files');assert.match(f.status(),/unavailable/);
  f.host.storage.workspaceMirrorContext=async()=>{f.rotate();return f.context;};
  await f.click('Save to temporary files');
  assert(!f.calls.includes('mirror'));assert.equal(f.saved.size,0);
});

test('reject foreign launch owners, mismatched context types and expired contexts',async t=>{
  const f=fixture();
  f.host.w.launchContext={owner:'someone-else',storage:'temporary',path:'/Lesson.game.json',version:1};
  await assert.rejects(f.start(), /Reopen Chess Study/);
  delete f.host.w.launchContext;
  const view=await f.start();t.after(()=>view.dispose());
  for (const bad of [{storage:'mirror'},{owner:'someone-else'},{valid:()=>false}]) {
    f.host.storage.workspaceMirrorContext=async()=>({...f.context,...bad});
    await f.click('Save to temporary files');assert.match(f.status(),/unavailable/);
  }
  assert.equal(f.saved.size,0);
});
