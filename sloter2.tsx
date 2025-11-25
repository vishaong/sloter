import React, { useState, useEffect, useRef } from 'react';
import { Upload, Play, RotateCcw, Copy, Download, History, Settings } from 'lucide-react';

const UniversalSlotMachine = () => {
  const [step, setStep] = useState('setup'); // setup, machine
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [csvData, setCsvData] = useState([]);
  const [headers, setHeaders] = useState([]);
  const [spinning, setSpinning] = useState(false);
  const [currentResult, setCurrentResult] = useState([]);
  const [history, setHistory] = useState([]);
  const [showHistory, setShowHistory] = useState(false);
  const [noDuplicates, setNoDuplicates] = useState(false);
  const [multiCount, setMultiCount] = useState(1);
  const [gradient, setGradient] = useState('');
  const [spinningSlots, setSpinningSlots] = useState([]);
  const [inputMethod, setInputMethod] = useState('file'); // 'file' or 'text'
  const [csvText, setCsvText] = useState('');
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [spinningEmojis, setSpinningEmojis] = useState([]);
  const [tempResult, setTempResult] = useState([]); // 슬롯이 멈추는 중간 결과
  
  const fileInputRef = useRef(null);
  const animationIntervals = useRef([]);
  const soundIntervals = useRef([]);
  const audioContextRef = useRef(null);

  // AudioContext 초기화 (한 번만)
  const getAudioContext = () => {
    if (!audioContextRef.current) {
      audioContextRef.current = new (window.AudioContext || window.webkitAudioContext)();
    }
    return audioContextRef.current;
  };

  // 과일 이모지
  const fruitEmojis = ['🍎', '🍊', '🍋', '🍌', '🍉', '🍇', '🍓', '🍒', '🍑', '🍍'];

  // 효과음 생성 (Web Audio API)
  const playSound = (frequency, duration) => {
    if (!soundEnabled) return;
    
    try {
      const audioContext = getAudioContext();
      
      // AudioContext가 suspended 상태면 resume
      if (audioContext.state === 'suspended') {
        audioContext.resume();
      }
      
      const oscillator = audioContext.createOscillator();
      const gainNode = audioContext.createGain();
      
      oscillator.connect(gainNode);
      gainNode.connect(audioContext.destination);
      
      oscillator.frequency.value = frequency;
      oscillator.type = 'sine';
      
      gainNode.gain.setValueAtTime(0.3, audioContext.currentTime);
      gainNode.gain.exponentialRampToValueAtTime(0.01, audioContext.currentTime + duration);
      
      oscillator.start(audioContext.currentTime);
      oscillator.stop(audioContext.currentTime + duration);
    } catch (e) {
      console.log('Audio not supported:', e);
    }
  };

  const playSpinSound = () => playSound(400, 0.1);
  const playStopSound = () => playSound(800, 0.15);
  const playTickSound = () => playSound(300, 0.05); // 돌아가는 중 틱틱 소리

  // 랜덤 그래디언트 생성
  const gradients = [
    'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
    'linear-gradient(135deg, #f093fb 0%, #f5576c 100%)',
    'linear-gradient(135deg, #4facfe 0%, #00f2fe 100%)',
    'linear-gradient(135deg, #43e97b 0%, #38f9d7 100%)',
    'linear-gradient(135deg, #fa709a 0%, #fee140 100%)',
    'linear-gradient(135deg, #30cfd0 0%, #330867 100%)',
    'linear-gradient(135deg, #a8edea 0%, #fed6e3 100%)',
    'linear-gradient(135deg, #ff9a9e 0%, #fecfef 100%)',
    'linear-gradient(135deg, #ffecd2 0%, #fcb69f 100%)',
    'linear-gradient(135deg, #ff6e7f 0%, #bfe9ff 100%)',
  ];

  useEffect(() => {
    setGradient(gradients[Math.floor(Math.random() * gradients.length)]);
  }, [step]);

  // Cleanup intervals on unmount
  useEffect(() => {
    return () => {
      animationIntervals.current.forEach(interval => clearInterval(interval));
      soundIntervals.current.forEach(interval => clearInterval(interval));
    };
  }, []);

  const handleFileUpload = (e) => {
    const file = e.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const text = event.target.result;
      processCSV(text);
    };

    reader.readAsText(file);
  };

  const processCSV = (text) => {
    const lines = text.split('\n').filter(line => line.trim());
    
    if (lines.length < 1) {
      alert('데이터를 입력해주세요.');
      return;
    }

    let headerLine, dataLines, columns;

    // 텍스트 입력 형식 감지: "속성: 값1, 값2, 값3"
    if (lines[0].includes(':')) {
      // 행 기반 형식 (텍스트 입력용)
      const parsedData = lines.map(line => {
        const [header, ...values] = line.split(':');
        return {
          header: header.trim(),
          values: values.join(':').split(',').map(v => v.trim()).filter(v => v)
        };
      });

      if (parsedData.length === 0 || parsedData.some(d => d.values.length === 0)) {
        alert('올바른 형식으로 입력해주세요.\n예: 직업: 전사, 마법사, 도적');
        return;
      }

      setHeaders(parsedData.map(d => d.header));
      setCsvData(parsedData.map(d => d.values));
    } else {
      // CSV 형식 (파일 업로드용)
      if (lines.length < 2) {
        alert('CSV 데이터에 최소 2줄(헤더 + 데이터)이 필요합니다.');
        return;
      }

      headerLine = lines[0].split(',').map(h => h.trim());
      dataLines = lines.slice(1).map(line => 
        line.split(',').map(cell => cell.trim())
      );

      // 전치(transpose): 열 기반으로 변환 - 각 열의 길이가 달라도 OK
      columns = headerLine.map((_, colIndex) => 
        dataLines.map(row => row[colIndex]).filter(cell => cell && cell.length > 0)
      );

      setHeaders(headerLine);
      setCsvData(columns);
    }
  };

  const handleTextInput = () => {
    if (!csvText.trim()) {
      alert('CSV 데이터를 입력해주세요.');
      return;
    }
    processCSV(csvText);
  };

  const startSlotMachine = () => {
    if (!title || csvData.length === 0) {
      alert('제목과 CSV 파일을 입력해주세요.');
      return;
    }
    setTempResult([]); // 슬롯 표시값 초기화
    setStep('machine');
    setGradient(gradients[Math.floor(Math.random() * gradients.length)]);
  };

  const spin = async () => {
    if (spinning) return;
    
    // AudioContext 활성화 (사용자 인터랙션 필요)
    const audioContext = getAudioContext();
    if (audioContext.state === 'suspended') {
      await audioContext.resume();
    }
    
    setSpinning(true);
    
    const results = [];
    
    for (let count = 0; count < multiCount; count++) {
      // 각 조합마다 초기화
      setSpinningSlots(headers.map(() => true));
      setTempResult(headers.map(() => null));
      
      // 각 슬롯에 과일 이모지 애니메이션 시작
      const initialEmojis = headers.map(() => fruitEmojis[Math.floor(Math.random() * fruitEmojis.length)]);
      setSpinningEmojis(initialEmojis);
      
      // 과일 회전 애니메이션
      animationIntervals.current = headers.map((_, index) => {
        return setInterval(() => {
          setSpinningEmojis(prev => {
            const newEmojis = [...prev];
            newEmojis[index] = fruitEmojis[Math.floor(Math.random() * fruitEmojis.length)];
            return newEmojis;
          });
        }, 100);
      });
      
      // 틱틱 효과음 (각 슬롯별로 독립적)
      soundIntervals.current = headers.map(() => {
        return setInterval(() => {
          playTickSound();
        }, 150);
      });
      
      // 스핀 시작 효과음
      playSpinSound();
      
      const result = [];
      
      // 각 슬롯을 순차적으로 멈춤
      for (let i = 0; i < headers.length; i++) {
        // 첫 번째 슬롯은 3초 후, 이후는 1초 간격
        await new Promise(resolve => setTimeout(resolve, i === 0 ? 3000 : 1000));
        
        let selectedItem;
        const availableItems = csvData[i];
        
        if (noDuplicates && count === 0) {
          // 중복 방지 모드
          const usedItems = history.map(h => h[i]);
          const unusedItems = availableItems.filter(item => !usedItems.includes(item));
          
          if (unusedItems.length > 0) {
            selectedItem = unusedItems[Math.floor(Math.random() * unusedItems.length)];
          } else {
            selectedItem = availableItems[Math.floor(Math.random() * availableItems.length)];
          }
        } else {
          selectedItem = availableItems[Math.floor(Math.random() * availableItems.length)];
        }
        
        result.push(selectedItem);
        
        // 해당 슬롯 애니메이션 중지
        if (animationIntervals.current[i]) {
          clearInterval(animationIntervals.current[i]);
        }
        
        // 해당 슬롯 틱틱 소리 중지
        if (soundIntervals.current[i]) {
          clearInterval(soundIntervals.current[i]);
        }
        
        // 즉시 결과 표시
        setTempResult(prev => {
          const newResult = [...prev];
          newResult[i] = selectedItem;
          return newResult;
        });
        
        setSpinningSlots(prev => {
          const newSpinning = [...prev];
          newSpinning[i] = false;
          return newSpinning;
        });
        
        // 멈춤 효과음
        playStopSound();
      }
      
      results.push(result);
      
      // 다음 조합이 있으면 잠깐 대기
      if (count < multiCount - 1) {
        await new Promise(resolve => setTimeout(resolve, 1000));
      }
    }
    
    setCurrentResult(results);
    setHistory(prev => [...results, ...prev].slice(0, 50)); // 최대 50개 이력 저장
    setSpinning(false);
  };

  const copyResult = (result) => {
    const text = headers.map((h, i) => `${h}: ${result[i]}`).join('\n');
    navigator.clipboard.writeText(text);
    alert('결과가 복사되었습니다!');
  };

  const downloadResults = () => {
    const text = currentResult.map((result, idx) => 
      `=== 조합 ${idx + 1} ===\n` + 
      headers.map((h, i) => `${h}: ${result[i]}`).join('\n')
    ).join('\n\n');
    
    const blob = new Blob([text], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${title}_결과.txt`;
    a.click();
  };

  const reset = () => {
    setStep('setup');
    setTitle('');
    setDescription('');
    setCsvData([]);
    setHeaders([]);
    setCurrentResult([]);
    setTempResult([]);
    setHistory([]);
    setNoDuplicates(false);
    setMultiCount(1);
    setInputMethod('file');
    setCsvText('');
    setSoundEnabled(true);
  };

  if (step === 'setup') {
    return (
      <div className="min-h-screen flex items-center justify-center p-4" 
           style={{ background: gradient }}>
        <div className="bg-white rounded-2xl shadow-2xl p-8 max-w-2xl w-full">
          <h1 className="text-4xl font-bold text-gray-800 mb-2 text-center">
            🎰 만능 슬롯 머신
          </h1>
          <p className="text-gray-500 text-center mb-8">
            무엇이든 돌려보세요!
          </p>

          <div className="space-y-6">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                제목 *
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="예: 캐릭터 생성기, 주제 추첨기..."
                className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-transparent"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                설명
              </label>
              <textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="슬롯머신에 대한 간단한 설명을 입력하세요..."
                rows="3"
                className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-transparent resize-none"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                CSV 데이터 입력 *
              </label>
              
              {/* 입력 방식 선택 - 토글 */}
              <div className="flex w-full bg-gray-200 rounded-lg p-1 mb-3">
                <button
                  onClick={() => setInputMethod('file')}
                  className={`flex-1 py-2 rounded-md font-medium transition-all ${
                    inputMethod === 'file'
                      ? 'bg-white text-purple-600 shadow-sm'
                      : 'text-gray-600 hover:text-gray-800'
                  }`}
                >
                  📁 파일 업로드
                </button>
                <button
                  onClick={() => setInputMethod('text')}
                  className={`flex-1 py-2 rounded-md font-medium transition-all ${
                    inputMethod === 'text'
                      ? 'bg-white text-purple-600 shadow-sm'
                      : 'text-gray-600 hover:text-gray-800'
                  }`}
                >
                  ✏️ 텍스트 입력
                </button>
              </div>

              {inputMethod === 'file' ? (
                <>
                  <input
                    ref={fileInputRef}
                    id="csv-upload"
                    type="file"
                    accept=".csv"
                    onChange={handleFileUpload}
                    className="hidden"
                  />
                  <label
                    htmlFor="csv-upload"
                    className="block border-2 border-dashed border-gray-300 rounded-lg p-8 text-center cursor-pointer hover:border-purple-500 hover:bg-purple-50 transition-all active:scale-95"
                  >
                    <Upload className="mx-auto mb-3 text-gray-400 pointer-events-none" size={40} />
                    <p className="text-gray-600 mb-1 pointer-events-none">
                      {csvData.length > 0 
                        ? `✓ ${headers.length}개 슬롯 로드됨`
                        : '터치하여 CSV 파일 선택'}
                    </p>
                    <p className="text-xs text-gray-400 pointer-events-none">
                      첫 행은 헤더로 인식됩니다
                    </p>
                  </label>
                </>
              ) : (
                <div>
                  <textarea
                    value={csvText}
                    onChange={(e) => setCsvText(e.target.value)}
                    placeholder="한 줄에 하나의 속성을 입력하세요&#10;&#10;형식: 속성명: 값1, 값2, 값3&#10;&#10;예시:&#10;직업: 전사, 마법사, 도적&#10;성격: 용감한, 지혜로운, 민첩한&#10;특기: 검술, 마법, 은신"
                    rows="8"
                    className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-transparent resize-none font-mono text-sm"
                  />
                  <button
                    onClick={handleTextInput}
                    className="mt-2 w-full bg-purple-600 text-white py-2 rounded-lg hover:bg-purple-700 transition-all"
                  >
                    텍스트 입력 완료
                  </button>
                  {csvData.length > 0 && (
                    <p className="mt-2 text-sm text-green-600">
                      ✓ {headers.length}개 슬롯 로드됨
                    </p>
                  )}
                </div>
              )}
            </div>

            {inputMethod === 'file' && (
              <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
                <p className="text-sm text-blue-800 font-medium mb-2">
                  💡 CSV 형식 예시:
                </p>
                <pre className="text-xs text-blue-700 bg-white p-3 rounded overflow-x-auto">
{`직업,성격,특기
전사,용감한,검술
마법사,지혜로운,마법
도적,민첩한,은신`}
                </pre>
              </div>
            )}

            <button
              onClick={startSlotMachine}
              disabled={!title || csvData.length === 0}
              className="w-full bg-gradient-to-r from-purple-600 to-pink-600 text-white py-4 rounded-lg font-semibold text-lg hover:from-purple-700 hover:to-pink-700 disabled:opacity-50 disabled:cursor-not-allowed transition-all transform hover:scale-105"
            >
              슬롯머신 시작하기 →
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen p-4" style={{ background: gradient }}>
      <div className="max-w-6xl mx-auto">
        {/* 헤더 */}
        <div className="bg-white/95 backdrop-blur rounded-2xl shadow-xl p-6 mb-6">
          <div className="flex justify-between items-start">
            <div>
              <h1 className="text-3xl font-bold text-gray-800 mb-2">{title}</h1>
              {description && (
                <p className="text-gray-600">{description}</p>
              )}
            </div>
            <button
              onClick={reset}
              className="flex items-center gap-2 px-4 py-2 bg-gray-200 hover:bg-gray-300 rounded-lg transition-all"
            >
              <RotateCcw size={18} />
              초기화
            </button>
          </div>
        </div>

        {/* 컨트롤 패널 */}
        <div className="bg-white/95 backdrop-blur rounded-2xl shadow-xl p-6 mb-6">
          <div className="flex flex-wrap gap-4 items-center justify-between">
            <div className="flex gap-4 flex-wrap">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={noDuplicates}
                  onChange={(e) => setNoDuplicates(e.target.checked)}
                  className="w-5 h-5 rounded"
                />
                <span className="text-sm font-medium">중복 방지</span>
              </label>
              
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={soundEnabled}
                  onChange={(e) => setSoundEnabled(e.target.checked)}
                  className="w-5 h-5 rounded"
                />
                <span className="text-sm font-medium">🔊 효과음</span>
              </label>
              
              <div className="flex items-center gap-2">
                <span className="text-sm font-medium">반복 실행:</span>
                <select
                  value={multiCount}
                  onChange={(e) => setMultiCount(Number(e.target.value))}
                  className="px-3 py-1 border rounded-lg"
                >
                  {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(n => (
                    <option key={n} value={n}>{n}회</option>
                  ))}
                </select>
              </div>
            </div>

            <button
              onClick={() => setShowHistory(!showHistory)}
              className="flex items-center gap-2 px-4 py-2 bg-gray-100 hover:bg-gray-200 rounded-lg transition-all"
            >
              <History size={18} />
              이력 {history.length > 0 && `(${history.length})`}
            </button>
          </div>
        </div>

        {/* 슬롯머신 */}
        <div className="bg-white/95 backdrop-blur rounded-2xl shadow-xl p-8 mb-6">
          <div className={`grid gap-4 mb-6 ${
            headers.length <= 3 ? 'grid-cols-1 sm:grid-cols-3' :
            headers.length <= 4 ? 'grid-cols-2 sm:grid-cols-4' :
            'grid-cols-2 sm:grid-cols-3 lg:grid-cols-5'
          }`}>
            {headers.map((header, index) => (
              <div key={index} className="flex flex-col items-center">
                <div className="text-sm font-semibold text-gray-600 mb-2">
                  {header}
                </div>
                <div className="w-full bg-gradient-to-br from-purple-100 to-pink-100 rounded-xl p-6 shadow-inner min-h-[120px] flex items-center justify-center relative overflow-hidden">
                  {spinningSlots[index] ? (
                    <div className="text-4xl">
                      {spinningEmojis[index] || '🍎'}
                    </div>
                  ) : tempResult[index] ? (
                    <div className="text-center">
                      <div className="text-2xl font-bold text-gray-800 animate-pulse">
                        {tempResult[index]}
                      </div>
                    </div>
                  ) : (
                    <div className="text-gray-400 text-center">?</div>
                  )}
                </div>
              </div>
            ))}
          </div>

          <button
            onClick={spin}
            disabled={spinning}
            className="w-full bg-gradient-to-r from-purple-600 to-pink-600 text-white py-4 rounded-xl font-bold text-xl hover:from-purple-700 hover:to-pink-700 disabled:opacity-50 disabled:cursor-not-allowed transition-all transform hover:scale-105 flex items-center justify-center gap-3 shadow-lg"
          >
            <Play size={24} fill="white" />
            {spinning ? '회전 중...' : '슬롯 돌리기!'}
          </button>
        </div>

        {/* 현재 결과 */}
        {currentResult.length > 0 && (
          <div className="bg-white/95 backdrop-blur rounded-2xl shadow-xl p-6 mb-6">
            <div className="flex justify-between items-center mb-4">
              <h3 className="text-xl font-bold text-gray-800">🎉 결과</h3>
              <div className="flex gap-2">
                {currentResult.length === 1 && (
                  <button
                    onClick={() => copyResult(currentResult[0])}
                    className="flex items-center gap-2 px-4 py-2 bg-blue-100 hover:bg-blue-200 rounded-lg transition-all text-sm"
                  >
                    <Copy size={16} />
                    복사
                  </button>
                )}
                <button
                  onClick={downloadResults}
                  className="flex items-center gap-2 px-4 py-2 bg-green-100 hover:bg-green-200 rounded-lg transition-all text-sm"
                >
                  <Download size={16} />
                  다운로드
                </button>
              </div>
            </div>
            
            <div className="space-y-4">
              {currentResult.map((result, idx) => (
                <div key={idx} className="bg-gradient-to-r from-purple-50 to-pink-50 rounded-lg p-4 border-2 border-purple-200">
                  {multiCount > 1 && (
                    <div className="font-bold text-purple-700 mb-2">조합 {idx + 1}</div>
                  )}
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
                    {headers.map((header, i) => (
                      <div key={i}>
                        <div className="text-xs text-gray-500 font-medium">{header}</div>
                        <div className="text-lg font-bold text-gray-800">{result[i]}</div>
                      </div>
                    ))}
                  </div>
                  {multiCount > 1 && (
                    <button
                      onClick={() => copyResult(result)}
                      className="mt-3 text-sm text-purple-600 hover:text-purple-700 flex items-center gap-1"
                    >
                      <Copy size={14} />
                      이 조합 복사
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* 이력 */}
        {showHistory && history.length > 0 && (
          <div className="bg-white/95 backdrop-blur rounded-2xl shadow-xl p-6">
            <div className="flex justify-between items-center mb-4">
              <h3 className="text-xl font-bold text-gray-800">📜 이전 결과</h3>
              <button
                onClick={() => setHistory([])}
                className="text-sm text-red-600 hover:text-red-700"
              >
                이력 지우기
              </button>
            </div>
            
            <div className="space-y-3 max-h-96 overflow-y-auto">
              {history.map((result, idx) => (
                <div key={idx} className="bg-gray-50 rounded-lg p-3 hover:bg-gray-100 transition-all">
                  <div className="flex justify-between items-start">
                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2 flex-1">
                      {headers.map((header, i) => (
                        <div key={i}>
                          <div className="text-xs text-gray-500">{header}</div>
                          <div className="text-sm font-semibold text-gray-700">{result[i]}</div>
                        </div>
                      ))}
                    </div>
                    <button
                      onClick={() => copyResult(result)}
                      className="ml-2 p-1 hover:bg-gray-200 rounded"
                    >
                      <Copy size={16} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default UniversalSlotMachine;