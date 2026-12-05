"""Full token coverage with window-mean embeddings for the MiniLM encoders."""
import numpy as np
import torch
from collections import OrderedDict
import hashlib
import json
from pathlib import Path
import sqlite3
import inspect
import platform

REPRESENTATION = 'complete-token-pcw-mean/v1'


def complete_provider(provider, *, cache_windows=False, disk_cache=None):
    """Keep GraphToolCall's native provider identity and model configuration."""
    if cache_windows and not hasattr(provider, '_complete_window_cache'):
        provider._complete_window_cache = OrderedDict()
    if not getattr(provider, '_complete_token_encoding', False) or cache_windows or disk_cache is not None:
        provider.encode_batch = lambda texts: encode_complete(provider._get_model(), texts,
            window_cache=getattr(provider, '_complete_window_cache', None), disk_cache=disk_cache).tolist()
        provider._complete_token_encoding = True
    return provider


class _BatchStore:
    """Build-only exact batch reuse. No text, pickle or process-wide DB handle.

    The key includes actual weights, tokenizer, modules, runtime, device and
    every ordered token in the batch. Cache misses keep original inference.
    A bounded SQLite store survives rebuilds; corrupted entries are recomputed.
    """
    def __init__(self, model, directory):
        identity = getattr(model, '_complete_batch_identity', None)
        if identity is None:
            digest = hashlib.sha256()
            import transformers
            tokenizer_config = json.loads(model.tokenizer.backend_tokenizer.to_str())
            # encode_complete explicitly sets these on every call. The Rust
            # tokenizer retains the last call's padding/truncation settings;
            # they are transient state, not a different vocabulary/normalizer.
            tokenizer_config['padding'] = tokenizer_config['truncation'] = None
            digest.update(json.dumps([REPRESENTATION, 'ordered-window-batch/v1', torch.__version__,
                transformers.__version__, str(model.device), torch.get_num_threads(), repr(model), model.max_seq_length,
                tokenizer_config, model.tokenizer.padding_side, model.tokenizer.pad_token_id,
                model.tokenizer.pad_token_type_id, model.tokenizer.model_input_names,
                platform.platform(), platform.machine(), torch.__config__.show(),
                torch.get_float32_matmul_precision(), torch.are_deterministic_algorithms_enabled(),
                inspect.getsource(_encode_complete)], ensure_ascii=False, sort_keys=True).encode())
            for name, tensor in model.state_dict().items():
                digest.update(name.encode()); digest.update(str(tensor.dtype).encode())
                digest.update(str(tuple(tensor.shape)).encode())
                digest.update(tensor.detach().cpu().contiguous().view(torch.uint8).numpy().tobytes())
            identity = digest.hexdigest()
            model._complete_batch_identity = identity
        self.identity = identity
        self.dimension = model.get_sentence_embedding_dimension()
        directory = Path(directory)
        directory.mkdir(parents=True, exist_ok=True, mode=0o700)
        target = directory/'batches.sqlite3'
        self.db = sqlite3.connect(target, timeout=30)
        target.chmod(0o600)
        self.db.execute('CREATE TABLE IF NOT EXISTS batches (key TEXT PRIMARY KEY, value BLOB NOT NULL, checksum TEXT NOT NULL, used INTEGER NOT NULL)')
        self.hits = self.misses = 0

    def key(self, batch):
        return hashlib.sha256(json.dumps([self.identity, batch], separators=(',', ':')).encode()).hexdigest()

    def get(self, key, count):
        row = self.db.execute('SELECT value, checksum FROM batches WHERE key=?', (key,)).fetchone()
        if row and len(row[0]) == count*self.dimension*4 and hashlib.sha256(row[0]).hexdigest() == row[1]:
            vectors = np.frombuffer(row[0], dtype='<f4').reshape(count, self.dimension)
            if np.isfinite(vectors).all():
                self.hits += 1
                self.db.execute('UPDATE batches SET used=unixepoch() WHERE key=?', (key,))
                return vectors
        self.misses += 1
        return None

    def put(self, key, vectors):
        raw = vectors.astype('<f4', copy=False).tobytes()
        self.db.execute('INSERT OR REPLACE INTO batches VALUES (?,?,?,unixepoch())',
            (key, raw, hashlib.sha256(raw).hexdigest()))
        # Bound retained vectors to 512 MiB; SQLite reuses freed pages.
        size = self.db.execute('SELECT sum(length(value)) FROM batches').fetchone()[0] or 0
        if size > 512*1024*1024:
            for old_key, length in self.db.execute('SELECT key,length(value) FROM batches ORDER BY used,key').fetchall():
                if size <= 480*1024*1024: break
                self.db.execute('DELETE FROM batches WHERE key=?', (old_key,)); size -= length
        self.db.commit()

    def close(self):
        self.db.commit()
        self.db.close()


def encode_complete(model, texts, batch_size=64, audit=None, window_cache=None, disk_cache=None):
    store = _BatchStore(model, disk_cache) if disk_cache is not None else None
    try:
        return _encode_complete(model, texts, batch_size, audit, window_cache, store)
    finally:
        if store is not None:
            store.close()


def _encode_complete(model, texts, batch_size, audit, window_cache, store):
    """Encode every source token; keep one normalized vector per input.

    Implements the unweighted PCW mean baseline from LongEmbed. Expert/tool
    identity remains at document level, with no extra routable graph nodes.
    """
    tokenizer = model.tokenizer
    limit = model.max_seq_length
    special = tokenizer.num_special_tokens_to_add(pair=False)
    if special != 2 or tokenizer('', truncation=False)['input_ids'] != [
            tokenizer.cls_token_id, tokenizer.sep_token_id]:
        raise ValueError('Encoder must use the verified CLS/text/SEP template')
    width = limit - special
    if width <= 0:
        raise ValueError('Encoder has no content-token budget')
    rows = []
    counts = {'documents': len(texts), 'chunks': 0, 'sourceTokens': 0,
              'coveredTokens': 0, 'overLimitDocuments': 0, 'maxSourceTokens': 0,
              'maxChunkTokens': 0}
    model.eval()
    for start in range(0, len(texts), batch_size):
        source = texts[start:start+batch_size]
        bare = tokenizer(source, add_special_tokens=False, truncation=False,
                         padding=False)['input_ids']
        windows, owners, actual = [], [], []
        for owner, ids in enumerate(bare):
            counts['sourceTokens'] += len(ids)
            counts['maxSourceTokens'] = max(counts['maxSourceTokens'], len(ids)+special)
            counts['overLimitDocuments'] += int(len(ids)+special > limit)
            for offset in range(0, max(1, len(ids)), width):
                piece = ids[offset:offset+width]
                window = [tokenizer.cls_token_id, *piece, tokenizer.sep_token_id]
                windows.append(window)
                owners.append(owner)
                actual.append(len(piece))
                counts['maxChunkTokens'] = max(counts['maxChunkTokens'], len(window))
        counts['coveredTokens'] += sum(actual)
        counts['chunks'] += len(windows)
        values = []
        with torch.inference_mode():
            for offset in range(0, len(windows), batch_size):
                batch = windows[offset:offset+batch_size]
                key = store.key(batch) if store is not None else None
                cached = store.get(key, len(batch)) if store is not None else None
                if cached is not None:
                    values.append(cached)
                    continue
                if window_cache is not None:
                    # Model and cache are owned by one immutable provider.
                    # Include the original padding width and every token ID.
                    # Reuse independent windows; always recompute changed ones.
                    keys = [(max(map(len, batch)), tuple(window)) for window in batch]
                    missing = [key for key in keys if key not in window_cache]
                    if missing:
                        features = tokenizer.pad({'input_ids': [list(key[1]) for key in missing]},
                            padding='max_length', max_length=keys[0][0], return_tensors='pt')
                        features = {key: value.to(model.device) for key, value in features.items()}
                        output = model(features)['sentence_embedding']
                        computed = torch.nn.functional.normalize(output.float(), dim=1).cpu().numpy()
                        fresh = dict(zip(missing, computed))
                    else:
                        fresh = {}
                    values.append(np.stack([fresh[key] if key in fresh else window_cache[key] for key in keys]))
                    for key in keys:
                        window_cache[key] = fresh[key] if key in fresh else window_cache[key]
                        window_cache.move_to_end(key)
                    while len(window_cache) > 512:
                        window_cache.popitem(last=False)
                    continue
                features = tokenizer.pad({'input_ids': batch}, padding=True, return_tensors='pt')
                features = {key: value.to(model.device) for key, value in features.items()}
                output = model(features)['sentence_embedding']
                computed = torch.nn.functional.normalize(output.float(), dim=1).cpu().numpy()
                values.append(computed)
                if store is not None:
                    store.put(key, computed)
        vectors = np.concatenate(values)
        pooled = np.zeros((len(source), vectors.shape[1]), dtype=np.float32)
        np.add.at(pooled, owners, vectors)
        pooled /= np.bincount(owners, minlength=len(source))[:, None]
        norms = np.linalg.norm(pooled, axis=1, keepdims=True)
        if np.any(norms == 0) or not np.isfinite(pooled).all():
            raise ValueError('Invalid complete document vector')
        rows.append(pooled / norms)
    if counts['sourceTokens'] != counts['coveredTokens']:
        raise AssertionError('Incomplete source-token coverage')
    if audit is not None:
        audit.update(counts)
        if store is not None:
            audit.update(batchCacheHits=store.hits, batchCacheMisses=store.misses)
    return np.concatenate(rows) if rows else np.empty(
        (0, model.get_sentence_embedding_dimension()), dtype=np.float32)
