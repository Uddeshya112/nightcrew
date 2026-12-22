"""Speech to timed words. Usage: hear.py video out.json language device compute model"""
import json, os, site, sys
from pathlib import Path

src, out, lang, device, compute, model = sys.argv[1:7]
if os.name == "nt":  # let the pip-installed NVIDIA libraries be found
    for base in [*site.getsitepackages(), site.getusersitepackages()]:
        for d in Path(base).glob("nvidia/*/bin"):
            os.add_dll_directory(str(d))
            os.environ["PATH"] = str(d) + os.pathsep + os.environ["PATH"]
from faster_whisper import WhisperModel

found, _ = WhisperModel(model, device=device, compute_type=compute).transcribe(src, language=lang, word_timestamps=True, vad_filter=True)
rows = [{"start": s.start, "end": s.end, "text": s.text.strip(),
         "words": [[round(w.start, 2), round(w.end, 2), w.word.strip()] for w in s.words or [] if w.word.strip()]} for s in found]
Path(out).write_text(json.dumps(rows, ensure_ascii=False), encoding="utf-8")
