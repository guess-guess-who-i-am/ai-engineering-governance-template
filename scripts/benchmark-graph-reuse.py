#!/usr/bin/env python3
"""Compare exact resident retrieval, without loading duplicate graphs/models.

Usage: python benchmark-graph-reuse.py --baseline-hooks /tmp/baseline-hooks
       --graph ~/.codex/skill-registry/skills.graph.json --output /tmp/result.json
Freeze all four baseline Python adapters before editing. This is an in-process
compute/queue experiment; use benchmark-graph-load.py separately for socket E2E.
"""
import argparse,concurrent.futures,hashlib,importlib.util,json,os,statistics,sys,time
from pathlib import Path

def module(name,file):
 spec=importlib.util.spec_from_file_location(name,file);value=importlib.util.module_from_spec(spec);spec.loader.exec_module(value);return value

def run(args):
 for key in ('HF_HUB_OFFLINE','TRANSFORMERS_OFFLINE'):os.environ[key]='1'
 for key in ('OMP_NUM_THREADS','MKL_NUM_THREADS','OPENBLAS_NUM_THREADS'):os.environ[key]='1'
 os.environ['TOKENIZERS_PARALLELISM']='false'
 root=Path(__file__).resolve().parents[1]
 baseline=module('baseline',Path(args.baseline_hooks)/'graph_skill_index.py')
 candidate=module('candidate',root/'codex-profile/mac/hooks/graph_skill_index.py')
 load=module('load_prompts',root/'scripts/benchmark-graph-load.py')
 from graph_tool_call.retrieval.keyword import BM25Scorer
 worker=baseline._GraphWorker(Path(args.graph).expanduser());begun=time.perf_counter();worker._load_if_stale()
 print(json.dumps({'loadSeconds':time.perf_counter()-begun}),flush=True)
 engines=[worker._english_graph._get_retrieval_engine(),worker._graph._get_retrieval_engine()]
 attributes=list(baseline._KEYWORD_ORIGINALS)
 def snapshot():return ([e._searcher.expand_from_seeds for e in engines],[e._get_bm25().score for e in engines],{n:getattr(BM25Scorer,n) for n in attributes})
 old=snapshot();baseline._restore_keyword_interpretation()
 candidate._accelerate_keyword_scoring(engines[0]);candidate.prepare_sparse_bm25(engines[1],chinese_phrases=True)
 for engine in engines:candidate.prepare_bm25_score_cache(engine);candidate.prepare_graph_expansion_cache(engine)
 new=snapshot()
 queries=[]
 for i in range(args.count):
  text=load.PROMPTS[i%len(load.PROMPTS)]
  text+=f' Independent task {i}, input task-{i}.md.' if text.isascii() else f' 独立任务编号{i}，输入文件task-{i}.md。'
  if args.long:text+=(' Preserve every input, constraint and original goal.' if text.isascii() else ' 保留所有原始输入、约束、目标和全部验证证据。')*12
  queries.append(text)
 digest=hashlib.sha256()
 with Path(args.graph).expanduser().open('rb') as stream:
  for chunk in iter(lambda:stream.read(1024*1024),b''):digest.update(chunk)
 expected=None;waves=[]
 def wave(label,state,width):
  nonlocal expected
  expansions,scores,methods=state
  for engine,fn,score in zip(engines,expansions,scores):engine._searcher.expand_from_seeds=fn;engine._get_bm25().score=score
  for name,fn in methods.items():setattr(BM25Scorer,name,staticmethod(fn))
  started=time.perf_counter();cpu=time.process_time();rows=[]
  arrivals=[second for second,size in enumerate([10,5,20,25,40]) for _ in range(size)]
  def retrieve(query):
   channel=worker._english_graph if query.isascii() else worker._graph
   return baseline._GraphWorker._retrieve(channel,query,8,{'expert':2,'skill':4,'mcp':2})
  with concurrent.futures.ThreadPoolExecutor(max_workers=width) as computing:
   def request(number):
    if args.pattern=='stagger':
     remaining=started+arrivals[number%100]-time.perf_counter()
     if remaining>0:time.sleep(remaining)
    arrival=time.perf_counter();result=computing.submit(retrieve,queries[number]).result()
    rows.append(time.perf_counter()-arrival);return result
   with concurrent.futures.ThreadPoolExecutor(max_workers=args.count) as clients:outputs=list(clients.map(request,range(args.count)))
  if expected is None:expected=outputs
  if outputs!=expected:raise AssertionError(label+': full results differ')
  ordered=sorted(rows)
  record={'variant':label,'workers':width,'count':len(outputs),'success':len(outputs),'p50Seconds':statistics.median(rows),
   'p95Seconds':ordered[int(.95*(len(rows)-1))],'wallSeconds':time.perf_counter()-started,'cpuSeconds':time.process_time()-cpu}
  waves.append(record);print(json.dumps(record),flush=True)
 # Warm both variants before the counterbalanced measured waves.
 wave('baseline-first',old,2);wave('candidate-first',new,2)
 for width in args.workers:
  for label,state in [('baseline-A',old),('candidate-B',new),('candidate-B2',new),('baseline-A2',old)]:wave(label,state,width)
 result={'schema':'graph-reuse-comparison/v1','graphSha256':digest.hexdigest(),'baselineSourceSha256':hashlib.sha256((Path(args.baseline_hooks)/'graph_skill_index.py').read_bytes()).hexdigest(),
  'candidateSourceSha256':hashlib.sha256((root/'codex-profile/mac/hooks/graph_skill_index.py').read_bytes()).hexdigest(),
  'pattern':args.pattern,'long':args.long,'fullResultsEqual':True,'waves':waves}
 Path(args.output).write_text(json.dumps(result,indent=2)+'\n')

if __name__=='__main__':
 parser=argparse.ArgumentParser();parser.add_argument('--baseline-hooks',required=True);parser.add_argument('--graph',required=True)
 parser.add_argument('--output',required=True);parser.add_argument('--count',type=int,default=100)
 parser.add_argument('--workers',type=int,nargs='+',default=[2]);parser.add_argument('--pattern',choices=['burst','stagger'],default='burst');parser.add_argument('--long',action='store_true')
 args=parser.parse_args()
 if not 1<=args.count<=100 or any(not 1<=n<=20 for n in args.workers):parser.error('count must be 1-100; workers 1-20')
 run(args)
