#!/usr/bin/env python3
"""Real encoders: persisted exact batches, incremental misses and corruption."""
import os,sys,sqlite3,tempfile,time,unittest
from pathlib import Path
for key in ('HF_HUB_OFFLINE','TRANSFORMERS_OFFLINE'):os.environ[key]='1'
for key in ('OMP_NUM_THREADS','MKL_NUM_THREADS','OPENBLAS_NUM_THREADS'):os.environ[key]='1'
os.environ['TOKENIZERS_PARALLELISM']='false'
sys.path.insert(0,os.environ.get('GRAPH_HOOKS',str(Path(__file__).resolve().parents[1]/'codex-profile/mac/hooks')))
from complete_embedding import encode_complete
import torch,numpy as np
from sentence_transformers import SentenceTransformer

class BatchCacheTests(unittest.TestCase):
 def test_real_bilingual_restart_change_corruption_and_model_identity(self):
  torch.set_num_threads(1)
  for name in ('sentence-transformers/all-MiniLM-L6-v2','paraphrase-multilingual-MiniLM-L12-v2'):
   with self.subTest(model=name),tempfile.TemporaryDirectory() as directory:
    model=SentenceTransformer(name,device='cpu')
    texts=[f'完整保留 source tokens {i} SQL database index '+('检索全部约束 '*85 if i==0 else '') for i in range(66)]
    expected=encode_complete(model,texts);times={};audit={}
    begun=time.perf_counter();cold=encode_complete(model,texts,disk_cache=directory,audit=audit);times['cold']=time.perf_counter()-begun
    self.assertGreater(audit['batchCacheMisses'],0)
    np.testing.assert_array_equal(cold,expected)
    # A new model instance owns no cached Python identity or DB handle.
    del model
    model=SentenceTransformer(name,device='cpu');calls=[];forward=model.forward
    def traced(features,**kw):calls.append(len(features['input_ids']));return forward(features,**kw)
    model.forward=traced
    begun=time.perf_counter();hot=encode_complete(model,texts,disk_cache=directory,audit=audit);times['warm']=time.perf_counter()-begun
    np.testing.assert_array_equal(hot,expected);self.assertEqual(calls,[]);self.assertEqual(audit['batchCacheMisses'],0)
    changed=list(texts);changed[-1]+=' hotels travel booking'
    incremental=encode_complete(model,changed,disk_cache=directory,audit=audit)
    self.assertEqual(audit['batchCacheMisses'],1);self.assertGreater(audit['batchCacheHits'],0)
    np.testing.assert_array_equal(incremental,encode_complete(model,changed))
    # A valid-looking DB record with damaged vector bytes must be discarded.
    with sqlite3.connect(Path(directory)/'batches.sqlite3') as db:db.execute("UPDATE batches SET checksum='damaged'")
    repaired=encode_complete(model,texts,disk_cache=directory,audit=audit)
    np.testing.assert_array_equal(repaired,expected);self.assertGreater(audit['batchCacheMisses'],0)
    # Runtime batch size changes the actual inference batches and cache keys.
    small=encode_complete(model,texts,batch_size=8,disk_cache=directory,audit=audit)
    np.testing.assert_array_equal(small,encode_complete(model,texts,batch_size=8));self.assertGreater(audit['batchCacheMisses'],0)
    del model
    model=SentenceTransformer(name,device='cpu')
    with torch.no_grad():next(model.parameters()).view(-1)[0].add_(.1)
    encode_complete(model,texts,disk_cache=directory,audit=audit)
    self.assertEqual(audit['batchCacheHits'],0)
    del model
    model=SentenceTransformer(name,device='cpu');model.tokenizer.padding_side='left'
    left=encode_complete(model,texts,disk_cache=directory,audit=audit)
    self.assertEqual(audit['batchCacheHits'],0)
    np.testing.assert_array_equal(left,encode_complete(model,texts))
    print(name,times,flush=True)
if __name__=='__main__':unittest.main()
