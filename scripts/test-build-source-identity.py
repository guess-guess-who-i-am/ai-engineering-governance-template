"""Query-only edits reuse the graph; real build dependencies invalidate it."""
import importlib.util,unittest
from pathlib import Path
p=Path(__file__).resolve().parents[1]/'codex-profile/mac/hooks/graph_skill_index.py'
spec=importlib.util.spec_from_file_location('indexer',p);g=importlib.util.module_from_spec(spec);spec.loader.exec_module(g)
class IdentityTests(unittest.TestCase):
 def test_actual_source_boundaries(self):
  source=p.read_text();identity=g.build_source_fingerprint(source)
  for old,new in [('QUERY_EXECUTION_MAX_MS = 55_000','QUERY_EXECUTION_MAX_MS = 66_000'),('max_workers=query_workers','max_workers=query_workers+1'),('np.flatnonzero(values > 0)','np.flatnonzero(values > 1)')]:
   self.assertIn(old,source);self.assertEqual(identity,g.build_source_fingerprint(source.replace(old,new)))
  for old,new in [("declared-name-capability-only/v1","changed/v2"),('return skill_path','return None'),('description +=','description ='),('output.parent/\'.embedding-batches\'','output.parent/\'.other-cache\'')]:
   self.assertIn(old,source);self.assertNotEqual(identity,g.build_source_fingerprint(source.replace(old,new)))
 def test_transitive_helpers_constants_and_unknown_layout(self):
  source='LIMIT=5\ndef helper(): return LIMIT\ndef build(args): return helper()\ndef query(): return 1\n'
  identity=g.build_source_fingerprint(source)
  self.assertEqual(identity,g.build_source_fingerprint(source.replace('query(): return 1','query(): return 2')))
  self.assertNotEqual(identity,g.build_source_fingerprint(source.replace('LIMIT=5','LIMIT=6')))
  self.assertNotEqual(identity,g.build_source_fingerprint(source.replace('return LIMIT','return LIMIT+1')))
  self.assertNotEqual(g.build_source_fingerprint('# old installer'),g.build_source_fingerprint('# other installer'))
if __name__=='__main__':unittest.main()
