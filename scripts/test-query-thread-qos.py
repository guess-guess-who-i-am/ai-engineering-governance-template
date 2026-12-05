"""Exercise the actual macOS query-thread policy without changing the caller."""
import concurrent.futures,ctypes,importlib.util,os,sys,unittest
from pathlib import Path
from unittest.mock import patch
p=Path(__file__).resolve().parents[1]/'codex-profile/mac/hooks/graph_skill_index.py'
s=importlib.util.spec_from_file_location('indexer',p);g=importlib.util.module_from_spec(s);s.loader.exec_module(g)
class QueryQosTests(unittest.TestCase):
 def test_other_platform_and_explicit_comparison_policy_do_not_load_native_library(self):
  with patch.object(g.sys,'platform','linux'),patch('ctypes.CDLL') as load:g.initialize_query_thread();load.assert_not_called()
  with patch.dict(os.environ,{'CODEX_GRAPH_QUERY_QOS':'default'}),patch('ctypes.CDLL') as load:g.initialize_query_thread();load.assert_not_called()
 @unittest.skipUnless(sys.platform=='darwin','requires macOS')
 def test_real_worker_is_user_initiated_and_caller_is_unchanged(self):
  lib=ctypes.CDLL('/usr/lib/libSystem.B.dylib');lib.pthread_self.restype=ctypes.c_void_p
  lib.pthread_get_qos_class_np.argtypes=[ctypes.c_void_p,ctypes.POINTER(ctypes.c_uint),ctypes.POINTER(ctypes.c_int)];lib.pthread_get_qos_class_np.restype=ctypes.c_int
  def qos():
   value=ctypes.c_uint()
   self.assertEqual(lib.pthread_get_qos_class_np(lib.pthread_self(),ctypes.byref(value),None),0)
   return value.value
  before=qos()
  with patch.dict(os.environ,{'CODEX_GRAPH_QUERY_QOS':'user-initiated'}),concurrent.futures.ThreadPoolExecutor(max_workers=1,initializer=g.initialize_query_thread) as pool:self.assertEqual(pool.submit(qos).result(),0x19)
  self.assertEqual(qos(),before)
if __name__=='__main__':unittest.main()
