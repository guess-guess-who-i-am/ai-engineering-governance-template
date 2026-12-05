#!/usr/bin/env node
// Real router, real Skill metadata and a private graph-protocol fixture.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdir,mkdtemp,readFile,writeFile,rm,realpath} from 'node:fs/promises';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import {recommendResources,renderRoutingContext} from '../codex-profile/.codex/hooks/skill-router.mjs';

const root=path.resolve(import.meta.dirname,'..');
const home=await realpath(await mkdtemp(path.join(os.tmpdir(),'purpose-route-')));
const registry=path.join(home,'skill-registry'),hooks=path.join(home,'hooks');
const graph=path.join(registry,'fixture.json');
const socket=path.join('/tmp',`codex-graph-${process.getuid()}`,createHash('sha256').update(graph).digest('hex').slice(0,24)+'.sock');
const names=['preserve-purpose','evolve-contracts','fix-regression-with-tdd'];
const entry=name=>path.join(root,'codex-profile/global-skills',name,'SKILL.md');
const fixtures=[
 {name:'irrelevant-contract',kind:'skill',path:entry('evolve-contracts')},
 ...['irrelevant-one','irrelevant-two','irrelevant-three'].map(name=>({name,kind:'skill',path:entry('evolve-contracts')})),
 ...['expert-one','expert-two'].map(name=>({name,kind:'expert',path:entry('evolve-contracts')})),
 ...['mcp-one','mcp-two'].map(name=>({name,kind:'mcp',mcp_server:'fixture'}))
].map(item=>({...item,description:'Fixture capability',score:1,confidence:'fixture'}));
let requests=0, includePurpose=false;
const server=net.createServer(connection=>{
 let raw='';connection.setEncoding('utf8');connection.on('data',chunk=>{
  raw+=chunk;if(!raw.includes('\n'))return;
  const payload=JSON.parse(raw.split('\n')[0]);
  assert.deepEqual(payload.category_slots,{expert:2,skill:4,mcp:2});
  requests++;connection.end(JSON.stringify({ok:true,results:includePurpose ? [{name:"preserve-purpose",kind:"skill",path:entry("preserve-purpose"),description:"preserve purpose",score:99},...fixtures] : fixtures})+'\n');
 });
});
const cases=[
 ['修改现有功能前，先查清原本目的、实现和消费者，再实现新需求。',true],
 ['Refactor the existing implementation and preserve required observable behavior.',true],
 ['修改现有HTTP API响应字段，同时更新调用方，保留权限检查和失败语义。',true,'evolve-contracts'],
 ['Change the existing API response fields and update consumers.',true,'evolve-contracts'],
 ['优化worker的重复加载与检索耗时，保持候选覆盖与完整结果。',true],
 ['修改之后原有功能坏了，复现回归并修复代码。',true],
 ['修改现有报告措辞，保留论据及结论含义。',true],
 ['更新现有配置，保持权限和失败处理。',true],
 ['调整Skill规则，同时保留原有任务范围。',true],
 ['Replace the current workflow while retaining required outputs.',true],
 ['修改现有代码，不要改变权限检查。',true],
 ['不要修改报告；请修改现有代码。',true],
 ['使用 $preserve-purpose 修改现有内容。',true],
 ['请把页面按钮改成蓝色',true],
 ['Update the existing component styling.',true],
 ['优化已有函数但保留返回顺序',true],
 ['调整现有表格公式',true],
 ['以前修改过代码',false],
 ['Why did refactoring break code?',false],
 ['Refactor existing code without changing required behavior.',true],
 ['优化worker但不要减少候选或降低结果完整性',true],
 ['Change the API response fields without breaking consumers.',true,'evolve-contracts'],
 ['Do not modify existing code without approval.',false],
 ['不要修改现有代码但不要丢失数据',false],
 ['hello',false],
 ['这个文件有几行',false],
 ['创建一个全新的项目',false],
 ['Create a new API from scratch.',false],
 ['解释修改现有代码是什么意思',false],
 ['Explain how to refactor code.',false],
 ['说明中写着“修改报告”，请解释。',false],
 ['Do not modify existing code.',false],
 ['不要修改现有配置',false],
 ['Do not use $preserve-purpose.',false],
 ['Compare refactoring existing code with writing new code.',false]
];
const saved=process.env.CODEX_HOME;
const savedPython=process.env.CODEX_GRAPH_TOOL_PYTHON;
let listening=false;
try{
 await mkdir(registry,{recursive:true});await mkdir(hooks,{recursive:true});await mkdir(path.dirname(socket),{recursive:true,mode:0o700});
 const skills=await Promise.all(names.map(async name=>({name,path:entry(name),description:(await readFile(entry(name),'utf8')).match(/^description: (.+)$/m)[1],source:'agents',rank:20})));
 await writeFile(path.join(registry,'skills-index.json'),JSON.stringify({skills,externalGraphPath:graph}));
 await writeFile(path.join(registry,'routing-rules.json'),await readFile(path.join(root,'codex-profile/.codex/skill-registry/routing-rules.json')));
 await writeFile(graph,'{}');await writeFile(path.join(hooks,'graph_skill_index.py'),'# socket fixture');
 await new Promise(resolve=>server.listen(socket,resolve));listening=true;
 process.env.CODEX_HOME=home;
 process.env.CODEX_GRAPH_TOOL_PYTHON=process.execPath;
 const rows=[];
 for(const [prompt,expected,specialized] of cases){
  const started=performance.now();
  const selected=await recommendResources({},prompt);
  const actual=selected.map(item=>item.skill.name);
  assert.equal(actual.includes('preserve-purpose'),expected,`${prompt}: ${actual}`);
  if(expected)assert(actual.indexOf('preserve-purpose')<actual.indexOf('irrelevant-contract'),`${prompt}: purpose guard lost to graph distractors`);
  if(specialized)assert(actual.includes(specialized),`${prompt}: lost specialized workflow`);
  for(const kind of ['expert','mcp'])assert.equal(selected.filter(item=>item.skill.kind===kind).length,2,'purpose guard consumed another category');
  assert(selected.length<=8,'expanded the context budget');
  const context=renderRoutingContext(selected,home);
  assert(!context.includes('## 工作方法'),'loaded full Skill body into recommendation');
  if(expected){assert(context.includes('Read: '+entry('preserve-purpose')));assert((await readFile(selected.find(item=>item.skill.name==='preserve-purpose').skill.path,'utf8')).startsWith('---\nname: preserve-purpose\n')); }
  rows.push({prompt,expected,actual,seconds:(performance.now()-started)/1000});
 }
 includePurpose=true;
 for(const prompt of ['Do not modify existing code.','Explain how to refactor code.','Create a new API from scratch.']){
  const selected=await recommendResources({},prompt);
  assert(!selected.some(item=>item.skill.name==='preserve-purpose'),`${prompt}: graph suggestion bypassed the action boundary`);
 }
 assert.equal(requests,cases.length+3,'bypassed graph retrieval');
 const local=JSON.parse(await readFile(path.join(registry,'skills-index.json'),'utf8'));
 delete local.externalGraphPath;
 await writeFile(path.join(registry,'skills-index.json'),JSON.stringify(local));
 const localOnly=await recommendResources({},'请把页面按钮改成蓝色');
 assert(localOnly.some(item=>item.skill.name==='preserve-purpose'),'precise route incorrectly required lexical overlap');
 console.log(JSON.stringify({status:'PASS',cases:rows.length+4,graphRequests:requests,width:1,retries:0,timeouts:0,rows}));
}finally{
 if(saved===undefined)delete process.env.CODEX_HOME;else process.env.CODEX_HOME=saved;
 if(savedPython===undefined)delete process.env.CODEX_GRAPH_TOOL_PYTHON;else process.env.CODEX_GRAPH_TOOL_PYTHON=savedPython;
 if(listening)await new Promise(resolve=>server.close(resolve));
 await rm(socket,{force:true});await rm(home,{recursive:true,force:true});
}
