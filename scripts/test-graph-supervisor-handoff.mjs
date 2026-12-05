import{spawn}from'node:child_process';import{mkdtemp,mkdir,writeFile,readFile,rm}from'node:fs/promises';import os from'node:os';import path from'node:path';import net from'node:net';import{createHash}from'node:crypto';import assert from'node:assert/strict';
const root=await mkdtemp(path.join(os.tmpdir(),'graph-handoff-'));const graph=path.join(root,'skill-registry/skills.graph.json');const events=path.join(root,'events');
const endpoint=`/tmp/codex-graph-${process.getuid()}/${createHash('sha256').update(graph).digest('hex').slice(0,24)}.sock`;
await mkdir(path.dirname(graph),{recursive:true});await mkdir(path.join(root,'tools/graph-tool-call-venv/bin'),{recursive:true});
await writeFile(path.join(root,'tools/graph-tool-call-venv/bin/python'),`#!/bin/sh\nprintf 'spawned %s\\n' "$CODEX_GRAPH_WORKER_OWNER" >> '${events}'\n`,{mode:0o700});
const owner=spawn(process.execPath,['-e',`const fs=require('node:fs');process.on('SIGTERM',()=>{fs.appendFileSync(process.argv[1],'drained\\n');process.exit(0)});console.log('ready');setInterval(()=>{},1000)`,events],{stdio:['ignore','pipe','pipe']});
await new Promise(resolve=>owner.stdout.once('data',resolve));
const server=net.createServer(connection=>connection.on('data',()=>connection.end(JSON.stringify({ok:true,pid:owner.pid,owner:'standalone',ready:false})+'\n')));
await new Promise(resolve=>server.listen(endpoint,resolve));owner.once('exit',()=>server.close());
const manager=spawn(process.execPath,['codex-profile/mac/hooks/graph-worker-supervisor.mjs','--query-workers','2'],{env:{...process.env,CODEX_HOME:root},stdio:'ignore'});
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
try{
 let value='';const until=Date.now()+7000;
 while(Date.now()<until){try{value=await readFile(events,'utf8');if(value.includes('spawned'))break;}catch{}await sleep(50);}
 assert.ok(value.startsWith('drained\n'),value);assert.match(value,/spawned login-service/);
 assert.equal(owner.exitCode,0);console.log('Fallback owner drained before service-owned replacement; service provenance passed to child.');
}finally{
 manager.kill('SIGTERM');owner.kill('SIGTERM');server.close();await sleep(1200);
 if(manager.exitCode===null)manager.kill('SIGKILL');await rm(endpoint,{force:true});await rm(root,{recursive:true,force:true});
}
