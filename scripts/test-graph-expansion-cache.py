#!/usr/bin/env python3
"""Compare pinned native BFS with generation-local cached traversal."""
import importlib.util,os,unittest
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
spec=importlib.util.spec_from_file_location('adapter',Path(os.environ.get('GRAPH_HOOKS',str(ROOT/'codex-profile/mac/hooks')))/'graph_skill_index.py')
g=importlib.util.module_from_spec(spec);spec.loader.exec_module(g)
from graph_tool_call import ToolGraph
class ExpansionTests(unittest.TestCase):
 def test_scores_ties_cycles_seed_order_and_mutable_results(self):
  graph=ToolGraph()
  graph.ingest_mcp_tools([{'name':f'tool_{i}','description':'search file' if i%2 else 'create report','inputSchema':{'type':'object','properties':{}}} for i in range(50)],server_name='fixture',detect_dependencies=False)
  for i in range(49):graph.add_relation(f'tool_{i}',f'tool_{i+1}','precedes')
  graph.add_relation('tool_7','tool_2','similar_to')
  searcher=graph._get_retrieval_engine()._searcher
  queries=[(seeds,d,k) for seeds in ([],['missing'],['tool_0'],['tool_0','tool_7'],['tool_7','tool_0'],['tool_0','tool_0']) for d in (0,1,2,4) for k in (0,1,8,60)]
  expected=[searcher.expand_from_seeds(s,max_depth=d,max_results=k) for s,d,k in queries]
  g.prepare_graph_expansion_cache(graph._get_retrieval_engine())
  self.assertTrue(searcher._codex_expansion_cache)
  for row,wanted in zip(queries,expected):
   s,d,k=row
   actual=searcher.expand_from_seeds(s,max_depth=d,max_results=k)
   self.assertEqual(actual,wanted,row)
   actual.append(('tamper',10))
   self.assertEqual(searcher.expand_from_seeds(s,max_depth=d,max_results=k),wanted)
  before=searcher._codex_sorted_edges.cache_info().misses
  searcher.expand_from_seeds(['tool_13','tool_14'],max_depth=2,max_results=17)
  first=searcher._codex_sorted_edges.cache_info().misses
  searcher.expand_from_seeds(['tool_13','tool_14'],max_depth=2,max_results=17)
  self.assertEqual(searcher._codex_sorted_edges.cache_info().misses,first)
if __name__=='__main__':unittest.main()
