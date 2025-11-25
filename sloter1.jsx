import React, { useMemo, useRef, useState, useEffect } from "react";
import Papa from "papaparse";
import { motion } from "framer-motion";
import { Upload, Play, Copy, Volume2, VolumeX, Shuffle, Loader2, ChevronDown, ChevronRight, ShieldCheck } from "lucide-react";

function classNames(...xs) { return xs.filter(Boolean).join(" "); }

function mulberry32(seed) {
  let t = seed >>> 0;
  return function() {
    t += 0x6D2B79F5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

function hashStringToSeed(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h += (h << 1) + (h << 4) + (h << 7) + (h << 8) + (h << 24);
  }
  return h >>> 0;
}

function cryptoRandom() {
  const arr = new Uint32Array(1);
  crypto.getRandomValues(arr);
  return arr[0] / 2**32;
}

function useSound(enabled) {
  const ctxRef = useRef(null);
  const ensureCtx = () => {
    if (!ctxRef.current) ctxRef.current = new (window.AudioContext || window.webkitAudioContext)();
    return ctxRef.current;
  };
  const playBeep = (freq = 800, dur = 0.04, gain = 0.03) => {
    if (!enabled) return;
    const ctx = ensureCtx();
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = "square";
    o.frequency.value = freq;
    g.gain.value = gain;
    o.connect(g); g.connect(ctx.destination);
    const t = ctx.currentTime;
    o.start(t); o.stop(t + dur);
  };
  return {
    tick: () => playBeep(1200, 0.03, 0.02),
    stop: () => playBeep(320, 0.08, 0.05),
  };
}

function parseCSVToColumns(csvText, delimiter) {
  const res = Papa.parse(csvText, { header: true, skipEmptyLines: true, delimiter });
  const headers = res.meta.fields || [];
  const columns = headers.map(() => []);
  for (const row of res.data) {
    headers.forEach((h, i) => {
      const v = (row[h] ?? "").toString().trim();
      if (v !== "") columns[i].push(v);
    });
  }
  return { headers, columns };
}

function comboKey(headers, comboMap) {
  return headers.map(h => (comboMap[h] ?? "")).join("\u001F");
}

function Reel({ values, label, fontSize, runId, stopAt, targetValue, sfx, widthClass, onStopped, running }) {
  const [display, setDisplay] = useState("");
  const activeRef = useRef(false);
  const timerRef = useRef(null);
  const spinTimerRef = useRef(null);
  useEffect(() => {
    if (!stopAt) return;
    if (!running) {
      activeRef.current = false;
      clearTimeout(timerRef.current);
      clearTimeout(spinTimerRef.current);
      const val = targetValue ?? values[0] ?? "—";
      setDisplay(val);
      return;
    }
    activeRef.current = true;
    let i = 0;
    let interval = 40;
    const startAt = performance.now();
    const spin = () => {
      if (!activeRef.current) return;
      i = (i + 1) % values.length;
      setDisplay(values[i]);
      sfx?.tick();
      const elapsed = performance.now() - startAt;
      const t = Math.min(1, elapsed / 1600);
      const eased = 1 - Math.pow(1 - t, 3);
      interval = 30 + eased * 160;
      spinTimerRef.current = setTimeout(spin, interval);
    };
    spin();
    const ms = Math.max(0, stopAt - performance.now());
    timerRef.current = setTimeout(() => {
      if (!activeRef.current) return;
      activeRef.current = false;
      clearTimeout(spinTimerRef.current);
      const val = targetValue ?? values[0] ?? "—";
      setDisplay(val);
      sfx?.stop();
      onStopped?.(label, val);
    }, ms);
    return () => { activeRef.current = false; clearTimeout(timerRef.current); clearTimeout(spinTimerRef.current); };
  }, [runId, values, stopAt, targetValue, sfx, label, onStopped, running]);
  return (
    <div className={classNames("flex flex-col items-center justify-center rounded-2xl bg-white/70 backdrop-blur border shadow-sm", widthClass, "px-3 py-4")}> 
      <div className="text-xs text-gray-500 mb-1 truncate max-w-full" title={label}>{label}</div>
      <div className="relative w-full h-16 sm:h-20 flex items-center justify-center overflow-hidden">
        <motion.div
          key={label}
          initial={{ y: -20, opacity: 0.4 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ type: "spring", stiffness: 260, damping: 18 }}
          className={classNames("font-semibold text-gray-900 text-center truncate", fontSize)}
          title={display}
        >
          {display || (values[0] || "—")}
        </motion.div>
      </div>
    </div>
  );
}

export default function CSVSlotMachine() {
  const [title, setTitle] = useState("");
  const [desc, setDesc] = useState("");
  const [delimiter, setDelimiter] = useState(",");
  const [seedMode, setSeedMode] = useState(true);
  const [seedText, setSeedText] = useState(() => new Date().toISOString().slice(0,10));
  const [soundOn, setSoundOn] = useState(true);
  const [loading, setLoading] = useState(false);
  const [headers, setHeaders] = useState([]);
  const [columns, setColumns] = useState([]);
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState({});
  const [history, setHistory] = useState([]);
  const [advOpen, setAdvOpen] = useState(false);
  const [avoidDupes, setAvoidDupes] = useState(true);
  const [weightInput, setWeightInput] = useState("");
  const [ruleInput, setRuleInput] = useState("");
  const RULE_MAX = 3;
  const seenRef = useRef(new Set());
  const [usedCount, setUsedCount] = useState(0);
  const sfx = useSound(soundOn);
  const fileInputRef = useRef(null);
  const [fileName, setFileName] = useState("");
  const openFilePicker = () => { if (fileInputRef.current) fileInputRef.current.click(); };
  const rng = useMemo(() => {
    if (seedMode) return mulberry32(hashStringToSeed(seedText || "seed"));
    return cryptoRandom;
  }, [seedMode, seedText]);
  const m = headers.length;
  const widthClass = useMemo(() => {
    if (m <= 3) return "min-w-[160px]";
    if (m <= 6) return "min-w-[120px]";
    return "min-w-[98px]";
  }, [m]);
  const fontSize = useMemo(() => {
    if (m <= 3) return "text-2xl sm:text-3xl";
    if (m <= 6) return "text-xl sm:text-2xl";
    return "text-lg sm:text-xl";
  }, [m]);

  const handleFile = (file) => {
    setLoading(true);
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const txt = reader.result.toString();
        const { headers, columns } = parseCSVToColumns(txt, delimiter);
        setHeaders(headers);
        setColumns(columns);
        setResult({});
        setHistory([]);
        seenRef.current = new Set();
        setUsedCount(0);
      } catch (e) {
        alert("CSV 파싱 중 오류가 발생했습니다. 구분자/인코딩을 확인하세요.");
      } finally {
        setLoading(false);
      }
    };
    reader.readAsText(file, "utf-8");
  };

  const totalCombos = useMemo(() => {
    if (!headers.length) return 0;
    try {
      return columns.reduce((acc, col) => acc * Math.max(1, (col?.length || 0)), 1);
    } catch { return 0; }
  }, [columns, headers.length]);

  const parsedWeights = useMemo(() => {
    const map = {};
    weightInput.split(/\n+/).map(s=>s.trim()).filter(Boolean).forEach(line=>{
      const [h,v,wRaw] = line.split(/\s*,\s*/);
      if (!h || !v || !wRaw) return;
      const wNum = Number(wRaw);
      if (!isFinite(wNum)) return;
      const w = Math.max(1, Math.min(100, Math.floor(wNum)));
      if (!map[h]) map[h] = {};
      map[h][v] = w;
    });
    return map;
  }, [weightInput]);

  const parsedBans = useMemo(() => {
    const lines = ruleInput.split(/\n+/).map(s=>s.trim()).filter(Boolean).slice(0, RULE_MAX);
    const combos = [];
    lines.forEach(line=>{
      const parts = line.split("-").map(s=>s.trim()).filter(Boolean);
      const pairs = [];
      parts.forEach(part=>{
        const [h,v] = part.split(/\s*,\s*/);
        if (h && v) pairs.push([h,v]);
      });
      if (pairs.length >= 2) combos.push(pairs);
    });
    return combos;
  }, [ruleInput]);

  const [runId, setRunId] = useState(0);
  const [stopTimes, setStopTimes] = useState([]);
  const [targetMap, setTargetMap] = useState({});
  const [stoppedCount, setStoppedCount] = useState(0);

  const pickWeighted = (colHeader, colValues) => {
    const weights = colValues.map(v => parsedWeights[colHeader]?.[v] ?? 1);
    const sum = weights.reduce((a,b)=>a+b,0);
    let r = (rng() || 0) * sum;
    for (let i=0;i<colValues.length;i++) { r -= weights[i]; if (r <= 0) return colValues[i]; }
    return colValues[colValues.length-1];
  };

  const violatesBan = (chosen) => {
    for (const pairs of parsedBans) {
      let ok = true;
      for (const [h,v] of pairs) { if ((chosen[h] ?? null) !== v) { ok = false; break; } }
      if (ok) return true;
    }
    return false;
  };

  const spinOnce = () => {
    if (!headers.length) { alert("먼저 CSV를 업로드하세요."); return; }
    const attemptLimit = 5000;
    let attempt = 0;
    let chosen = {};
    const exhausted = avoidDupes && totalCombos > 0 && usedCount >= totalCombos;
    if (exhausted) { alert("모든 조합이 소진되었습니다. (중복 방지 옵션)\n고급 옵션에서 중복 방지를 해제하세요."); return; }
    do {
      chosen = {};
      for (let i = 0; i < headers.length; i++) {
        const h = headers[i];
        const col = columns[i] && columns[i].length ? columns[i] : ["—"];
        chosen[h] = pickWeighted(h, col);
      }
      attempt++;
      if (violatesBan(chosen)) continue;
      if (!avoidDupes) break;
    } while ((avoidDupes && seenRef.current.has(comboKey(headers, chosen))) && attempt < attemptLimit);
    if (violatesBan(chosen)) { alert("금지 규칙과 충돌했습니다. 입력된 규칙을 확인하세요."); return; }
    if (avoidDupes && seenRef.current.has(comboKey(headers, chosen))) {
      alert("적절한 새로운 조합을 찾지 못했습니다. (규모가 작거나 거의 소진)\n중복 방지를 해제하거나 CSV를 조정해 보세요.");
      return;
    }
    const now = performance.now();
    const plan = headers.map((_, i) => now + 600 + i * 360 + 900);
    setTargetMap(chosen);
    setStopTimes(plan);
    setResult({});
    setStoppedCount(0);
    setRunning(true);
    setRunId(id => id + 1);
  };

  const handleStopped = (label, v) => {
    setResult(prev => ({ ...prev, [label]: v }));
    setStoppedCount(c => c + 1);
  };

  useEffect(() => {
    if (!running) return;
    if (stoppedCount === headers.length && headers.length > 0) {
      setRunning(false);
      setHistory(prev => [{ time: new Date().toLocaleString(), value: targetMap }, ...prev].slice(0, 200));
      const key = comboKey(headers, targetMap);
      if (!seenRef.current.has(key)) {
        seenRef.current.add(key);
        setUsedCount(seenRef.current.size);
      }
    }
  }, [stoppedCount, headers.length, running, targetMap]);

  const displayMap = useMemo(() => {
    if (running) return result;
    const hasTarget = Object.keys(targetMap || {}).length > 0;
    return hasTarget ? targetMap : result;
  }, [running, result, targetMap]);

  const resultText = useMemo(() => {
    if (!headers.length) return "";
    return headers.map(h => `${h}: ${displayMap[h] ?? "—"}`).join(" | ");
  }, [headers, displayMap]);

  const copyResult = async () => {
    if (!resultText) return;
    try { await navigator.clipboard.writeText(resultText); } catch {}
  };

  const reelValues = useMemo(() => {
    return columns.map(col => {
      if (!col || col.length === 0) return ["—"];
      const start = Math.floor((rng() || 0) * col.length);
      return [...col.slice(start), ...col.slice(0, start)];
    });
  }, [columns, rng, runId]);

  const gridColsClass = useMemo(() => {
    if (m <= 3) return "grid-cols-1 sm:grid-cols-3";
    if (m <= 6) return "grid-cols-2 sm:grid-cols-3 md:grid-cols-6";
    return "grid-cols-3 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8";
  }, [m]);

  const weightPlaceholder = `열,값,가중치
예) 직업,마법사,80`;
  const rulePlaceholder = `열1,값1-열2,값2-...-열n,값n
최대 3줄(3개 조합)까지 입력 가능
예) 종족,드워프-직업,마법사-무기,도끼`;

  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-50 to-slate-100 text-slate-900">
      <div className="max-w-6xl mx-auto px-4 pt-6 pb-3">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">{title || "만능 슬롯 머신"}</h1>
            <p className="text-sm text-slate-600">{desc || "무엇이든 돌려보세요!"}</p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setSoundOn(v => !v)}
              className="inline-flex items-center gap-1 rounded-xl border bg-white px-3 py-2 text-sm shadow-sm hover:bg-slate-50"
              title={soundOn ? "효과음 끄기" : "효과음 켜기"}
            >
              {soundOn ? <Volume2 size={16}/> : <VolumeX size={16}/>} {soundOn ? "SFX On" : "SFX Off"}
            </button>
          </div>
        </div>
      </div>

      <div className="max-w-6xl mx-auto px-4">
        <div className="rounded-2xl border bg-white shadow-sm p-4 md:p-6">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="space-y-3">
              <label className="block text-sm font-medium">제목</label>
              <input className="w-full rounded-xl border px-3 py-2" placeholder="예: 캐릭터 생성기"
                     value={title} onChange={e=>setTitle(e.target.value)} />
              <label className="block text-sm font-medium mt-3">설명</label>
              <input className="w-full rounded-xl border px-3 py-2" placeholder="간단한 설명을 적어주세요"
                     value={desc} onChange={e=>setDesc(e.target.value)} />
              <div className="mt-3 flex items-center gap-2">
                <label className="text-sm font-medium">구분자</label>
                <select className="rounded-xl border px-2 py-1" value={delimiter} onChange={e=>setDelimiter(e.target.value)}>
                  <option value=",">콤마 ,</option>
                  <option value="\t">탭 \t</option>
                  <option value=";">세미콜론 ;</option>
                  <option value="|">파이프 |</option>
                </select>
              </div>
              <div className="mt-3 flex items-center gap-2">
                <label className="text-sm font-medium">시드 고정</label>
                <input type="checkbox" checked={seedMode} onChange={e=>setSeedMode(e.target.checked)} />
                <input className="flex-1 rounded-xl border px-3 py-2"
                       disabled={!seedMode}
                       value={seedText}
                       onChange={e=>setSeedText(e.target.value)}
                       placeholder="예: 2025-10-02"/>
              </div>
            </div>
            <motion.div
              className="md:col-span-2 relative border-2 border-dashed rounded-2xl p-6 bg-slate-50 flex flex-col items-center justify-center cursor-pointer select-none"
              whileTap={{ scale: 0.98 }}
              onClick={()=>fileInputRef.current?.click()}
              role="button"
              tabIndex={0}
              onKeyDown={(e)=>{ if(e.key==='Enter'||e.key===' '){ e.preventDefault(); fileInputRef.current?.click(); } }}
            >
              {loading && (
                <div className="absolute inset-0 bg-white/70 backdrop-blur flex items-center justify-center rounded-2xl">
                  <Loader2 className="animate-spin mr-2"/> 로딩 중…
                </div>
              )}
              <Upload className="opacity-60 mb-2"/>
              <p className="text-sm text-slate-700 mb-2 text-center">
                {fileName ? `선택된 파일: ${fileName}` : "여기를 탭/클릭하여 CSV 파일을 선택하세요"}
              </p>
              <input
                ref={fileInputRef}
                type="file"
                className="sr-only"
                accept=".csv,text/csv"
                onChange={e=>{ const f=e.target.files?.[0]; if(f){ setFileName(f.name); handleFile(f); } }}
              />
              {headers.length>0 && (
                <div className="mt-2 text-xs text-slate-600 text-center">인식된 슬롯: {headers.join(", ")}</div>
              )}
            </motion.div>
          </div>

          <div className="mt-5">
            <button
              className="w-full flex items-center justify-between rounded-xl border bg-slate-50 px-4 py-2 text-sm hover:bg-slate-100"
              onClick={()=>setAdvOpen(o=>!o)}
              aria-expanded={advOpen}
            >
              <span className="inline-flex items-center gap-2 font-medium"><ShieldCheck size={16}/> 고급 옵션</span>
              {advOpen ? <ChevronDown size={16}/> : <ChevronRight size={16}/>}
            </button>
            {advOpen && (
              <div className="mt-3 grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="rounded-xl border p-3">
                  <label className="inline-flex items-center gap-2 text-sm">
                    <input type="checkbox" checked={avoidDupes} onChange={e=>setAvoidDupes(e.target.checked)} />
                    조합 중복 방지
                  </label>
                  <div className="mt-2 text-xs text-slate-600">총 조합 수: <b>{totalCombos || "—"}</b> · 사용됨: <b>{usedCount}</b></div>
                </div>
                <div className="rounded-xl border p-3">
                  <div className="text-sm font-medium mb-2">가중치/희소도</div>
                  <textarea className="w-full h-28 rounded-xl border px-3 py-2 text-sm whitespace-pre-line" placeholder={`열,값,가중치\n예) 직업,마법사,80`} value={weightInput} onChange={e=>setWeightInput(e.target.value)} />
                </div>
                <div className="rounded-xl border p-3">
                  <div className="text-sm font-medium mb-2">금지/의존 규칙</div>
                  <textarea className="w-full h-28 rounded-xl border px-3 py-2 text-sm whitespace-pre-line" placeholder={`열1,값1-열2,값2-...-열n,값n\n최대 3줄(3개 조합)까지 입력 가능\n예) 종족,드워프-직업,마법사-무기,도끼`} value={ruleInput} onChange={e=>setRuleInput(e.target.value)} />
                </div>
              </div>
            )}
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-2">
            <button
              onClick={spinOnce}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 text-white w-full md:w-auto md:min-w-[240px] px-8 md:px-16 py-3 text-lg shadow hover:bg-slate-800 disabled:opacity-50"
              disabled={!headers.length || running}
            >
              <Play size={16}/> 돌리기
            </button>
            <button
              onClick={copyResult}
              className="inline-flex items-center gap-2 rounded-xl border px-4 py-2 shadow-sm hover:bg-slate-50 disabled:opacity-50"
              disabled={!headers.length}
            >
              <Copy size={16}/> 결과 복사
            </button>
            <div className="text-xs text-slate-500 ml-auto">슬롯 개수에 따라 폰트/칸 폭이 자동 조절됩니다.</div>
          </div>
        </div>
      </div>

      <div className="max-w-6xl mx-auto px-4 mt-6">
        <div className="rounded-2xl border bg-white shadow-sm p-4 md:p-6">
          {headers.length===0 ? (
            <div className="text-center text-slate-500 py-12">CSV를 업로드하면 슬롯이 나타납니다.</div>
          ) : (
            <div className={classNames("grid gap-3", gridColsClass)}>
              {headers.map((h, idx) => (
                <Reel
                  key={`${h}-${runId}`}
                  values={reelValues[idx]}
                  label={h}
                  fontSize={fontSize}
                  runId={runId}
                  stopAt={stopTimes[idx]}
                  targetValue={targetMap[h]}
                  widthClass={widthClass}
                  sfx={sfx}
                  onStopped={handleStopped}
                  running={running}
                />
              ))}
            </div>
          )}
          {headers.length>0 && (
            <div className="mt-4 rounded-xl bg-slate-50 border px-4 py-3 text-sm flex items-center gap-2">
              <Shuffle size={16} className="opacity-70"/>
              <div className="truncate" title={resultText}>{resultText || "아직 결과가 없습니다."}</div>
            </div>
          )}
        </div>
      </div>

      <div className="max-w-6xl mx-auto px-4 mt-6 mb-16">
        <div className="rounded-2xl border bg-white shadow-sm p-4 md:p-6">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-lg font-semibold">이력</h2>
            <div className="text-xs text-slate-500">최근 {history.length}개</div>
          </div>
          {history.length===0 ? (
            <div className="text-sm text-slate-500">아직 이력이 없습니다.</div>
          ) : (
            <ul className="space-y-2 max-h-64 overflow-auto pr-2">
              {history.map((h, i) => (
                <li key={i} className="text-sm flex items-start gap-2">
                  <span className="shrink-0 text-[11px] text-slate-500 mt-0.5">{h.time}</span>
                  <span className="whitespace-pre-wrap">{Object.entries(h.value).map(([k,v])=>`${k}: ${v}`).join(" | ")}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <footer className="text-center text-[11px] text-slate-500 pb-8">
        CSV Slot Machine • 클라이언트 전용 • 효과음/애니메이션 토글 가능 • 고급 옵션(중복 방지/가중치/금지 규칙)
      </footer>
    </div>
  );
}
