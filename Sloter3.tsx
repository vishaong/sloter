import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import Papa from 'papaparse';
import { motion, AnimatePresence } from 'framer-motion';
import {
    Upload, Play, RotateCcw, Copy, Download, History, Settings,
    Volume2, VolumeX, Shuffle, ShieldCheck, ChevronDown, ChevronRight,
    Loader2, Sparkles, Zap
} from 'lucide-react';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

// --- Utility Functions ---

function cn(...inputs: ClassValue[]) {
    return twMerge(clsx(inputs));
}

// Seeded Random Generator (Mulberry32)
function mulberry32(seed: number) {
    let t = seed >>> 0;
    return function () {
        t += 0x6D2B79F5;
        let r = Math.imul(t ^ (t >>> 15), 1 | t);
        r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
        return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
    };
}

function hashStringToSeed(str: string) {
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
    return arr[0] / 2 ** 32;
}

// Sound Hook
function useSound(enabled: boolean) {
    const ctxRef = useRef<AudioContext | null>(null);

    const ensureCtx = useCallback(() => {
        if (!ctxRef.current) {
            ctxRef.current = new (window.AudioContext || (window as any).webkitAudioContext)();
        }
        if (ctxRef.current.state === 'suspended') {
            ctxRef.current.resume();
        }
        return ctxRef.current;
    }, []);

    const playTone = useCallback((freq: number, type: OscillatorType, duration: number, gainVal: number) => {
        if (!enabled) return;
        try {
            const ctx = ensureCtx();
            const o = ctx.createOscillator();
            const g = ctx.createGain();
            o.type = type;
            o.frequency.value = freq;
            g.gain.setValueAtTime(gainVal, ctx.currentTime);
            g.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + duration);
            o.connect(g);
            g.connect(ctx.destination);
            o.start();
            o.stop(ctx.currentTime + duration);
        } catch (e) {
            console.error("Audio play failed", e);
        }
    }, [enabled, ensureCtx]);

    return {
        tick: () => playTone(800, 'square', 0.05, 0.05),
        stop: () => playTone(400, 'sine', 0.2, 0.1),
        win: () => {
            if (!enabled) return;
            const ctx = ensureCtx();
            const now = ctx.currentTime;
            [0, 0.1, 0.2].forEach((offset, i) => {
                const o = ctx.createOscillator();
                const g = ctx.createGain();
                o.type = 'triangle';
                o.frequency.value = 600 + (i * 200);
                g.gain.setValueAtTime(0.1, now + offset);
                g.gain.linearRampToValueAtTime(0, now + offset + 0.3);
                o.connect(g);
                g.connect(ctx.destination);
                o.start(now + offset);
                o.stop(now + offset + 0.3);
            });
        }
    };
}

// --- Types ---

type SlotData = {
    headers: string[];
    columns: string[][];
};

type HistoryItem = {
    id: string;
    timestamp: string;
    values: Record<string, string>;
};

// --- Components ---

const Reel = ({
    values,
    label,
    targetValue,
    isSpinning,
    stopDelay,
    onStopped,
    sfx
}: {
    values: string[],
    label: string,
    targetValue: string | null,
    isSpinning: boolean,
    stopDelay: number,
    onStopped: () => void,
    sfx: any
}) => {
    const [display, setDisplay] = useState(values[0] || "?");
    const controlsRef = useRef<{ stop: boolean }>({ stop: false });

    useEffect(() => {
        if (isSpinning) {
            controlsRef.current.stop = false;
            let speed = 50;
            let lastTick = 0;

            const spin = (time: number) => {
                if (controlsRef.current.stop) return;

                if (time - lastTick > speed) {
                    const randomVal = values[Math.floor(Math.random() * values.length)];
                    setDisplay(randomVal);
                    sfx.tick();
                    lastTick = time;
                }
                requestAnimationFrame(spin);
            };

            requestAnimationFrame(spin);

            const timer = setTimeout(() => {
                controlsRef.current.stop = true;
                if (targetValue) {
                    setDisplay(targetValue);
                    sfx.stop();
                    onStopped();
                }
            }, stopDelay);

            return () => {
                controlsRef.current.stop = true;
                clearTimeout(timer);
            };
        } else if (targetValue) {
            setDisplay(targetValue);
        }
    }, [isSpinning, targetValue, values, stopDelay, onStopped, sfx]);

    return (
        <div className="flex flex-col items-center gap-2">
            <div className="text-xs font-medium text-slate-500 uppercase tracking-wider max-w-[120px] truncate" title={label}>
                {label}
            </div>
            <div className="relative w-full h-24 sm:h-32 bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden flex items-center justify-center group hover:border-indigo-300 transition-colors">
                <div className="absolute inset-x-0 top-0 h-8 bg-gradient-to-b from-slate-100/80 to-transparent z-10 pointer-events-none" />
                <div className="absolute inset-x-0 bottom-0 h-8 bg-gradient-to-t from-slate-100/80 to-transparent z-10 pointer-events-none" />

                <AnimatePresence mode='popLayout'>
                    <motion.div
                        key={display}
                        initial={{ y: -20, opacity: 0.5, filter: 'blur(4px)' }}
                        animate={{ y: 0, opacity: 1, filter: 'blur(0px)' }}
                        exit={{ y: 20, opacity: 0.5, filter: 'blur(4px)' }}
                        transition={{ duration: 0.1 }}
                        className="text-xl sm:text-2xl font-bold text-slate-800 text-center px-2 break-words max-w-full"
                    >
                        {display}
                    </motion.div>
                </AnimatePresence>
            </div>
        </div>
    );
};

// --- Main Component ---

export default function Sloter3() {
    // -- State: Setup --
    const [mode, setMode] = useState<'setup' | 'play'>('setup');
    const [title, setTitle] = useState("Universal Slot Machine");
    const [desc, setDesc] = useState("Spin anything you want!");
    const [rawInput, setRawInput] = useState("");
    const [inputMethod, setInputMethod] = useState<'file' | 'text'>('file');
    const [delimiter, setDelimiter] = useState(",");

    // -- State: Data --
    const [slotData, setSlotData] = useState<SlotData>({ headers: [], columns: [] });

    // -- State: Config --
    const [soundEnabled, setSoundEnabled] = useState(true);
    const [multiSpinCount, setMultiSpinCount] = useState(1);
    const [noDuplicates, setNoDuplicates] = useState(false);
    const [seedMode, setSeedMode] = useState(false);
    const [seedText, setSeedText] = useState("");
    const [weightsRaw, setWeightsRaw] = useState("");
    const [rulesRaw, setRulesRaw] = useState("");

    // -- State: Runtime --
    const [isSpinning, setIsSpinning] = useState(false);
    const [currentTargets, setCurrentTargets] = useState<Record<string, string> | null>(null);
    const [history, setHistory] = useState<HistoryItem[]>([]);
    const [showHistory, setShowHistory] = useState(false);
    const [showSettings, setShowSettings] = useState(false);

    // -- Refs --
    const fileInputRef = useRef<HTMLInputElement>(null);
    const seenCombos = useRef<Set<string>>(new Set());
    const sfx = useSound(soundEnabled);

    // -- Derived --
    const hasData = slotData.headers.length > 0;

    // -- Logic: Parsing --
    const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = (evt) => {
            const text = evt.target?.result?.toString() || "";
            parseData(text);
        };
        reader.readAsText(file);
    };

    const parseData = (text: string) => {
        try {
            // Try to detect if it's the "Key: Val, Val" format from Sloter2
            if (text.includes(':') && !text.includes('\n')) {
                // Single line special case or just treat as CSV? Let's stick to CSV for robustness unless it clearly matches the other format.
                // Actually, let's support the simple "Header: v1, v2" format line by line
                const lines = text.split('\n').filter(l => l.trim());
                if (lines.some(l => l.includes(':'))) {
                    const headers: string[] = [];
                    const columns: string[][] = [];
                    lines.forEach(line => {
                        const [h, vals] = line.split(':');
                        if (h && vals) {
                            headers.push(h.trim());
                            columns.push(vals.split(',').map(v => v.trim()).filter(Boolean));
                        }
                    });
                    if (headers.length > 0) {
                        setSlotData({ headers, columns });
                        return;
                    }
                }
            }

            // Default to CSV
            const res = Papa.parse(text, { header: true, skipEmptyLines: true, delimiter });
            if (res.errors.length > 0 && res.data.length === 0) throw new Error("Parse error");

            const headers = res.meta.fields || [];
            const columns = headers.map(h => res.data.map((row: any) => row[h]?.trim()).filter(Boolean));

            setSlotData({ headers, columns });
        } catch (e) {
            alert("Failed to parse data. Please check the format.");
        }
    };

    // -- Logic: Randomness --
    const rng = useMemo(() => {
        if (seedMode && seedText) return mulberry32(hashStringToSeed(seedText));
        return cryptoRandom;
    }, [seedMode, seedText]);

    const parsedWeights = useMemo(() => {
        const map: Record<string, Record<string, number>> = {};
        weightsRaw.split('\n').forEach(line => {
            const [col, val, w] = line.split(',').map(s => s.trim());
            if (col && val && w) {
                if (!map[col]) map[col] = {};
                map[col][val] = Number(w) || 1;
            }
        });
        return map;
    }, [weightsRaw]);

    const parsedRules = useMemo(() => {
        // Simple ban rules: "Col1,Val1-Col2,Val2" means if Col1=Val1 AND Col2=Val2, it's banned.
        return rulesRaw.split('\n').map(line => {
            return line.split('-').map(part => {
                const [col, val] = part.split(',').map(s => s.trim());
                return { col, val };
            }).filter(r => r.col && r.val);
        }).filter(group => group.length > 1);
    }, [rulesRaw]);

    const pickValue = (colIdx: number) => {
        const header = slotData.headers[colIdx];
        const values = slotData.columns[colIdx];
        if (!values || values.length === 0) return "—";

        const weights = values.map(v => parsedWeights[header]?.[v] ?? 1);
        const totalWeight = weights.reduce((a, b) => a + b, 0);
        let r = rng() * totalWeight;

        for (let i = 0; i < values.length; i++) {
            r -= weights[i];
            if (r <= 0) return values[i];
        }
        return values[values.length - 1];
    };

    const generateCombo = () => {
        let attempt = 0;
        const maxAttempts = 1000;

        while (attempt < maxAttempts) {
            attempt++;
            const combo: Record<string, string> = {};
            slotData.headers.forEach((h, i) => {
                combo[h] = pickValue(i);
            });

            // Check Rules
            const isBanned = parsedRules.some(ruleGroup => {
                return ruleGroup.every(r => combo[r.col] === r.val);
            });
            if (isBanned) continue;

            // Check Duplicates
            const key = JSON.stringify(combo);
            if (noDuplicates && seenCombos.current.has(key)) continue;

            return combo;
        }
        return null; // Failed to find valid combo
    };

    // -- Logic: Spin --
    const spin = async () => {
        if (isSpinning) return;
        if (!hasData) return;

        setIsSpinning(true);

        // Multi-spin loop
        for (let i = 0; i < multiSpinCount; i++) {
            const target = generateCombo();
            if (!target) {
                alert("Could not generate a valid combination (checked rules/duplicates).");
                break;
            }

            // If it's not the first spin of a multi-spin, wait a bit
            if (i > 0) await new Promise(r => setTimeout(r, 1500));

            setCurrentTargets(target);

            // Wait for animation to "finish" visually
            // We'll use a fixed delay for simplicity in this logic controller, 
            // while the UI components handle the staggered stopping.
            const maxDelay = 1000 + (slotData.headers.length * 500);
            await new Promise(r => setTimeout(r, maxDelay));

            // Record history
            const newItem: HistoryItem = {
                id: crypto.randomUUID(),
                timestamp: new Date().toLocaleTimeString(),
                values: target
            };
            setHistory(prev => [newItem, ...prev]);
            seenCombos.current.add(JSON.stringify(target));
            sfx.win();
        }

        setIsSpinning(false);
    };

    // -- Render Helpers --
    const reset = () => {
        setMode('setup');
        setSlotData({ headers: [], columns: [] });
        setHistory([]);
        seenCombos.current.clear();
        setCurrentTargets(null);
    };

    const copyResults = () => {
        if (!history.length) return;
        const txt = history.map(h =>
            Object.entries(h.values).map(([k, v]) => `${k}: ${v}`).join(', ')
        ).join('\n');
        navigator.clipboard.writeText(txt);
        alert("Copied to clipboard!");
    };

    const downloadResults = () => {
        if (!history.length) return;
        const txt = history.map(h =>
            `[${h.timestamp}] ` + Object.entries(h.values).map(([k, v]) => `${k}: ${v}`).join(', ')
        ).join('\n');
        const blob = new Blob([txt], { type: 'text/plain' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `slot-results-${Date.now()}.txt`;
        a.click();
    };

    // --- Views ---

    if (mode === 'setup') {
        return (
            <div className="min-h-screen bg-gradient-to-br from-indigo-50 via-purple-50 to-pink-50 flex items-center justify-center p-4">
                <motion.div
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="bg-white/80 backdrop-blur-xl rounded-3xl shadow-2xl border border-white/50 p-6 md:p-10 max-w-2xl w-full"
                >
                    <div className="text-center mb-8">
                        <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-gradient-to-br from-indigo-500 to-purple-600 text-white mb-4 shadow-lg transform -rotate-6">
                            <Sparkles size={32} />
                        </div>
                        <h1 className="text-3xl md:text-4xl font-bold text-slate-900 mb-2">Universal Slot Machine</h1>
                        <p className="text-slate-500">Create your own random generator in seconds.</p>
                    </div>

                    <div className="space-y-6">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <div>
                                <label className="block text-sm font-medium text-slate-700 mb-1">Title</label>
                                <input
                                    value={title}
                                    onChange={e => setTitle(e.target.value)}
                                    className="w-full px-4 py-2 rounded-xl border border-slate-200 focus:ring-2 focus:ring-indigo-500 focus:border-transparent outline-none transition-all"
                                    placeholder="e.g. Character Generator"
                                />
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-slate-700 mb-1">Description</label>
                                <input
                                    value={desc}
                                    onChange={e => setDesc(e.target.value)}
                                    className="w-full px-4 py-2 rounded-xl border border-slate-200 focus:ring-2 focus:ring-indigo-500 focus:border-transparent outline-none transition-all"
                                    placeholder="Optional short description"
                                />
                            </div>
                        </div>

                        <div>
                            <div className="flex items-center justify-between mb-2">
                                <label className="block text-sm font-medium text-slate-700">Data Source</label>
                                <div className="flex bg-slate-100 rounded-lg p-1">
                                    <button
                                        onClick={() => setInputMethod('file')}
                                        className={cn("px-3 py-1 text-xs font-medium rounded-md transition-all", inputMethod === 'file' ? "bg-white shadow text-indigo-600" : "text-slate-500 hover:text-slate-700")}
                                    >
                                        File Upload
                                    </button>
                                    <button
                                        onClick={() => setInputMethod('text')}
                                        className={cn("px-3 py-1 text-xs font-medium rounded-md transition-all", inputMethod === 'text' ? "bg-white shadow text-indigo-600" : "text-slate-500 hover:text-slate-700")}
                                    >
                                        Text Input
                                    </button>
                                </div>
                            </div>

                            {inputMethod === 'file' ? (
                                <div
                                    onClick={() => fileInputRef.current?.click()}
                                    className="border-2 border-dashed border-slate-300 rounded-2xl p-8 flex flex-col items-center justify-center text-center cursor-pointer hover:border-indigo-400 hover:bg-indigo-50/50 transition-all group"
                                >
                                    <input ref={fileInputRef} type="file" accept=".csv" className="hidden" onChange={handleFileUpload} />
                                    <div className="w-12 h-12 rounded-full bg-indigo-100 text-indigo-600 flex items-center justify-center mb-3 group-hover:scale-110 transition-transform">
                                        <Upload size={20} />
                                    </div>
                                    <p className="text-sm font-medium text-slate-700">Click to upload CSV</p>
                                    <p className="text-xs text-slate-500 mt-1">or drag and drop here</p>
                                </div>
                            ) : (
                                <textarea
                                    value={rawInput}
                                    onChange={e => { setRawInput(e.target.value); parseData(e.target.value); }}
                                    className="w-full h-32 px-4 py-3 rounded-xl border border-slate-200 focus:ring-2 focus:ring-indigo-500 focus:border-transparent outline-none transition-all text-sm font-mono"
                                    placeholder={`Option 1: Header\nVal1\nVal2\n\nOption 2: Col1, Col2\nA, B`}
                                />
                            )}

                            {hasData && (
                                <div className="mt-3 flex items-center gap-2 text-sm text-emerald-600 bg-emerald-50 px-3 py-2 rounded-lg">
                                    <ShieldCheck size={16} />
                                    <span>Loaded {slotData.headers.length} columns successfully!</span>
                                </div>
                            )}
                        </div>

                        <button
                            onClick={() => setMode('play')}
                            disabled={!hasData}
                            className="w-full py-4 bg-gradient-to-r from-indigo-600 to-purple-600 text-white rounded-xl font-bold text-lg shadow-lg shadow-indigo-200 hover:shadow-xl hover:scale-[1.02] active:scale-[0.98] transition-all disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:scale-100"
                        >
                            Start Machine
                        </button>
                    </div>
                </motion.div>
            </div>
        );
    }

    return (
        <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
            {/* Header */}
            <header className="bg-white border-b border-slate-200 sticky top-0 z-50">
                <div className="max-w-7xl mx-auto px-4 h-16 flex items-center justify-between">
                    <div className="flex items-center gap-3">
                        <button onClick={reset} className="p-2 hover:bg-slate-100 rounded-lg transition-colors" title="Back to Setup">
                            <RotateCcw size={20} className="text-slate-500" />
                        </button>
                        <div>
                            <h1 className="font-bold text-slate-800 leading-tight">{title}</h1>
                            <p className="text-xs text-slate-500 hidden sm:block">{desc}</p>
                        </div>
                    </div>

                    <div className="flex items-center gap-2">
                        <button
                            onClick={() => setSoundEnabled(!soundEnabled)}
                            className={cn("p-2 rounded-lg transition-colors", soundEnabled ? "bg-indigo-50 text-indigo-600" : "hover:bg-slate-100 text-slate-400")}
                        >
                            {soundEnabled ? <Volume2 size={20} /> : <VolumeX size={20} />}
                        </button>
                        <button
                            onClick={() => setShowHistory(!showHistory)}
                            className={cn("p-2 rounded-lg transition-colors relative", showHistory ? "bg-indigo-50 text-indigo-600" : "hover:bg-slate-100 text-slate-500")}
                        >
                            <History size={20} />
                            {history.length > 0 && (
                                <span className="absolute top-1 right-1 w-2 h-2 bg-red-500 rounded-full" />
                            )}
                        </button>
                        <button
                            onClick={() => setShowSettings(!showSettings)}
                            className={cn("p-2 rounded-lg transition-colors", showSettings ? "bg-indigo-50 text-indigo-600" : "hover:bg-slate-100 text-slate-500")}
                        >
                            <Settings size={20} />
                        </button>
                    </div>
                </div>
            </header>

            <main className="flex-1 max-w-7xl mx-auto w-full p-4 md:p-8 flex flex-col gap-8">

                {/* Settings Panel (Collapsible) */}
                <AnimatePresence>
                    {showSettings && (
                        <motion.div
                            initial={{ height: 0, opacity: 0 }}
                            animate={{ height: 'auto', opacity: 1 }}
                            exit={{ height: 0, opacity: 0 }}
                            className="overflow-hidden"
                        >
                            <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm grid grid-cols-1 md:grid-cols-3 gap-6">
                                <div className="space-y-3">
                                    <h3 className="font-semibold text-sm text-slate-900 flex items-center gap-2">
                                        <Zap size={16} className="text-amber-500" /> General
                                    </h3>
                                    <div className="flex items-center justify-between text-sm">
                                        <span className="text-slate-600">Multi-Spin Count</span>
                                        <input
                                            type="number"
                                            min="1" max="10"
                                            value={multiSpinCount}
                                            onChange={e => setMultiSpinCount(Math.max(1, Math.min(10, Number(e.target.value))))}
                                            className="w-16 px-2 py-1 border rounded text-center"
                                        />
                                    </div>
                                    <label className="flex items-center gap-2 text-sm text-slate-600 cursor-pointer">
                                        <input type="checkbox" checked={noDuplicates} onChange={e => setNoDuplicates(e.target.checked)} className="rounded text-indigo-600" />
                                        No Duplicates
                                    </label>
                                    <label className="flex items-center gap-2 text-sm text-slate-600 cursor-pointer">
                                        <input type="checkbox" checked={seedMode} onChange={e => setSeedMode(e.target.checked)} className="rounded text-indigo-600" />
                                        Use Seed
                                    </label>
                                    {seedMode && (
                                        <input
                                            value={seedText}
                                            onChange={e => setSeedText(e.target.value)}
                                            placeholder="Enter seed..."
                                            className="w-full px-3 py-1.5 text-sm border rounded-lg"
                                        />
                                    )}
                                </div>

                                <div className="space-y-2">
                                    <h3 className="font-semibold text-sm text-slate-900">Weights</h3>
                                    <textarea
                                        value={weightsRaw}
                                        onChange={e => setWeightsRaw(e.target.value)}
                                        placeholder="Column, Value, Weight&#10;e.g. Class, Wizard, 50"
                                        className="w-full h-24 text-xs p-2 border rounded-lg resize-none font-mono"
                                    />
                                </div>

                                <div className="space-y-2">
                                    <h3 className="font-semibold text-sm text-slate-900">Rules (Bans)</h3>
                                    <textarea
                                        value={rulesRaw}
                                        onChange={e => setRulesRaw(e.target.value)}
                                        placeholder="Col1,Val1 - Col2,Val2&#10;(Excludes this combo)"
                                        className="w-full h-24 text-xs p-2 border rounded-lg resize-none font-mono"
                                    />
                                </div>
                            </div>
                        </motion.div>
                    )}
                </AnimatePresence>

                {/* Slot Machine Display */}
                <div className="flex-1 flex flex-col items-center justify-center min-h-[400px]">
                    <div className={cn(
                        "grid gap-4 w-full max-w-5xl transition-all",
                        slotData.headers.length <= 3 ? "grid-cols-1 sm:grid-cols-3" :
                            slotData.headers.length <= 4 ? "grid-cols-2 sm:grid-cols-4" :
                                "grid-cols-2 sm:grid-cols-3 lg:grid-cols-5"
                    )}>
                        {slotData.headers.map((header, idx) => (
                            <Reel
                                key={header}
                                label={header}
                                values={slotData.columns[idx] || []}
                                targetValue={currentTargets?.[header] ?? null}
                                isSpinning={isSpinning}
                                stopDelay={1000 + (idx * 500)}
                                onStopped={() => { }}
                                sfx={sfx}
                            />
                        ))}
                    </div>

                    <div className="mt-12 w-full max-w-md">
                        <button
                            onClick={spin}
                            disabled={isSpinning}
                            className="group relative w-full h-16 bg-gradient-to-r from-indigo-600 to-purple-600 rounded-2xl shadow-xl shadow-indigo-200 flex items-center justify-center overflow-hidden transition-all hover:scale-[1.02] active:scale-[0.98] disabled:opacity-70 disabled:cursor-not-allowed disabled:hover:scale-100"
                        >
                            <div className="absolute inset-0 bg-white/20 translate-y-full group-hover:translate-y-0 transition-transform duration-300" />
                            <div className="relative flex items-center gap-3 text-white font-bold text-xl">
                                {isSpinning ? (
                                    <>
                                        <Loader2 className="animate-spin" /> Spinning...
                                    </>
                                ) : (
                                    <>
                                        <Play fill="currentColor" /> SPIN!
                                    </>
                                )}
                            </div>
                        </button>
                    </div>
                </div>

                {/* History Panel */}
                {showHistory && (
                    <motion.div
                        initial={{ opacity: 0, y: 50 }}
                        animate={{ opacity: 1, y: 0 }}
                        className="fixed inset-x-0 bottom-0 z-40 bg-white border-t border-slate-200 shadow-[0_-10px_40px_rgba(0,0,0,0.1)] rounded-t-3xl max-h-[50vh] flex flex-col"
                    >
                        <div className="p-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/50 rounded-t-3xl">
                            <h3 className="font-semibold text-slate-800 flex items-center gap-2">
                                <History size={18} /> History
                            </h3>
                            <div className="flex gap-2">
                                <button onClick={copyResults} className="p-2 hover:bg-white rounded-lg text-slate-600 transition-colors" title="Copy All">
                                    <Copy size={18} />
                                </button>
                                <button onClick={downloadResults} className="p-2 hover:bg-white rounded-lg text-slate-600 transition-colors" title="Download TXT">
                                    <Download size={18} />
                                </button>
                                <button onClick={() => setShowHistory(false)} className="p-2 hover:bg-white rounded-lg text-slate-400 hover:text-slate-600 transition-colors">
                                    <ChevronDown size={20} />
                                </button>
                            </div>
                        </div>
                        <div className="flex-1 overflow-y-auto p-4 space-y-3">
                            {history.length === 0 ? (
                                <div className="text-center text-slate-400 py-8">No spins yet.</div>
                            ) : (
                                history.map((item) => (
                                    <div key={item.id} className="bg-slate-50 rounded-xl p-3 border border-slate-100 flex flex-col sm:flex-row sm:items-center gap-3">
                                        <span className="text-xs font-mono text-slate-400 shrink-0">{item.timestamp}</span>
                                        <div className="flex-1 flex flex-wrap gap-2">
                                            {Object.entries(item.values).map(([k, v]) => (
                                                <span key={k} className="inline-flex items-center px-2 py-1 rounded-md bg-white border border-slate-200 text-xs text-slate-700">
                                                    <span className="opacity-50 mr-1">{k}:</span> {v}
                                                </span>
                                            ))}
                                        </div>
                                    </div>
                                ))
                            )}
                        </div>
                    </motion.div>
                )}
            </main>
        </div>
    );
}
