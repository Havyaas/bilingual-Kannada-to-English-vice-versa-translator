import React, { useState, useRef, useCallback } from 'react';
import { GoogleGenAI, LiveServerMessage, Modality } from '@google/genai';
import { Mic, MicOff, Volume2, Languages, Loader2 } from 'lucide-react';

// --- Utility Functions for Audio ---
function encode(bytes: Uint8Array) {
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function decode(base64: string) {
  const binaryString = atob(base64);
  const bytes = new Uint8Array(binaryString.length);
  for (let i = 0; i < binaryString.length; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  return bytes;
}

async function decodeAudioData(data: Uint8Array, ctx: AudioContext, sampleRate: number, numChannels: number): Promise<AudioBuffer> {
  const dataInt16 = new Int16Array(data.buffer);
  const frameCount = dataInt16.length / numChannels;
  const buffer = ctx.createBuffer(numChannels, frameCount, sampleRate);
  for (let channel = 0; channel < numChannels; channel++) {
    const channelData = buffer.getChannelData(channel);
    for (let i = 0; i < frameCount; i++) {
      channelData[i] = dataInt16[i * numChannels + channel] / 32768.0;
    }
  }
  return buffer;
}

const App: React.FC = () => {
  const [isActive, setIsActive] = useState(false);
  const [isConnecting, setIsConnecting] = useState(false);
  const [history, setHistory] = useState<{ type: 'user' | 'model', text: string, isFinal: boolean }[]>([]);

  const sessionRef = useRef<any>(null);
  const audioContextInRef = useRef<AudioContext | null>(null);
  const audioContextOutRef = useRef<AudioContext | null>(null);
  const sourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());
  const nextStartTimeRef = useRef<number>(0);
  
  // Mutable refs for building current transcripts
  const currentInputText = useRef('');
  const currentOutputText = useRef('');

  const stopSession = useCallback(() => {
    if (sessionRef.current) { sessionRef.current.close(); sessionRef.current = null; }
    if (audioContextInRef.current) { audioContextInRef.current.close(); audioContextInRef.current = null; }
    if (audioContextOutRef.current) { audioContextOutRef.current.close(); audioContextOutRef.current = null; }
    sourcesRef.current.forEach(s => { try { s.stop(); } catch(e) {} });
    sourcesRef.current.clear();
    setIsActive(false);
    setIsConnecting(false);
    currentInputText.current = '';
    currentOutputText.current = '';
  }, []);

  const startSession = async () => {
    setIsConnecting(true);
    setHistory([]);
    currentInputText.current = '';
    currentOutputText.current = '';

    try {
      const ai = new GoogleGenAI({ apiKey: process.env.API_KEY || '' });
      const inCtx = new AudioContext({ sampleRate: 16000 });
      const outCtx = new AudioContext({ sampleRate: 24000 });
      audioContextInRef.current = inCtx;
      audioContextOutRef.current = outCtx;

      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      
      const sessionPromise = ai.live.connect({
        model: 'gemini-2.5-flash-native-audio-preview-12-2025',
        callbacks: {
          onopen: () => {
            const source = inCtx.createMediaStreamSource(stream);
            const processor = inCtx.createScriptProcessor(4096, 1, 1);
            processor.onaudioprocess = (e) => {
              const inputData = e.inputBuffer.getChannelData(0);
              const int16 = new Int16Array(inputData.length);
              for (let i = 0; i < inputData.length; i++) int16[i] = inputData[i] * 32768;
              sessionPromise.then(s => s.sendRealtimeInput({ 
                media: { data: encode(new Uint8Array(int16.buffer)), mimeType: 'audio/pcm;rate=16000' } 
              }));
            };
            source.connect(processor);
            processor.connect(inCtx.destination);
            setIsActive(true);
            setIsConnecting(false);
          },
          onmessage: async (msg: LiveServerMessage) => {
            // Handle User Input Transcription
            if (msg.serverContent?.inputTranscription) {
              currentInputText.current += msg.serverContent.inputTranscription.text;
              setHistory(prev => {
                const filtered = prev.filter(h => h.isFinal || h.type !== 'user');
                return [...filtered, { type: 'user', text: currentInputText.current, isFinal: false }];
              });
            }

            // Handle Model Output Transcription
            if (msg.serverContent?.outputTranscription) {
              currentOutputText.current += msg.serverContent.outputTranscription.text;
              setHistory(prev => {
                const filtered = prev.filter(h => h.isFinal || h.type !== 'model');
                return [...filtered, { type: 'model', text: currentOutputText.current, isFinal: false }];
              });
            }
            
            // Turn Complete: Lock in the transcripts
            if (msg.serverContent?.turnComplete) {
              setHistory(prev => {
                const finalUser = currentInputText.current;
                const finalModel = currentOutputText.current;
                // Remove the "live" entries and add "final" ones
                const base = prev.filter(h => h.isFinal);
                const newHistory = [...base];
                if (finalUser) newHistory.push({ type: 'user', text: finalUser, isFinal: true });
                if (finalModel) newHistory.push({ type: 'model', text: finalModel, isFinal: true });
                return newHistory;
              });
              currentInputText.current = '';
              currentOutputText.current = '';
            }

            // Handle Audio Output
            const audioData = msg.serverContent?.modelTurn?.parts[0]?.inlineData?.data;
            if (audioData) {
              nextStartTimeRef.current = Math.max(nextStartTimeRef.current, outCtx.currentTime);
              const buffer = await decodeAudioData(decode(audioData), outCtx, 24000, 1);
              const source = outCtx.createBufferSource();
              source.buffer = buffer;
              source.connect(outCtx.destination);
              source.start(nextStartTimeRef.current);
              nextStartTimeRef.current += buffer.duration;
              sourcesRef.current.add(source);
            }

            // Handle Interruption
            if (msg.serverContent?.interrupted) {
              sourcesRef.current.forEach(s => { try { s.stop(); } catch(e) {} });
              sourcesRef.current.clear();
              nextStartTimeRef.current = 0;
            }
          },
          onerror: stopSession,
          onclose: stopSession
        },
        config: {
          responseModalities: [Modality.AUDIO],
          inputAudioTranscription: {},
          outputAudioTranscription: {},
          systemInstruction: "You are a specialized English-Kannada real-time speech translator. Rule 1: Translate English audio to Kannada speech. Rule 2: Translate Kannada audio to English speech. Rule 3: Output ONLY the translated text and speech. Do not say things like 'The translation is' or 'Sure'. Just provide the raw translation.",
          speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Kore' } } }
        }
      });
      sessionRef.current = await sessionPromise;
    } catch (e) {
      stopSession();
      alert("Error accessing microphone or API. Please refresh.");
    }
  };

  return (
    <div className="flex flex-col h-full bg-[#020617] text-slate-100 p-4 md:p-8 font-sans overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-emerald-500/20 rounded-xl border border-emerald-500/30">
            <Languages className="w-6 h-6 text-emerald-400" />
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight text-white leading-none">BILINGUAL BRIDGE</h1>
            <p className="text-[10px] text-emerald-500/70 font-mono mt-1 tracking-widest uppercase">EN ↔ KN Realtime</p>
          </div>
        </div>
        
        {isActive && (
          <div className="flex items-center gap-2 px-3 py-1 bg-emerald-500/10 rounded-full border border-emerald-500/20">
            <div className="w-2 h-2 bg-emerald-400 rounded-full animate-ping" />
            <span className="text-[10px] font-bold text-emerald-400 uppercase tracking-widest">Live Connection</span>
          </div>
        )}
      </div>

      {/* Main Transcript Area */}
      <div className="flex-1 bg-slate-900/30 backdrop-blur-sm rounded-[2rem] border border-white/5 p-6 overflow-y-auto mb-8 flex flex-col gap-6 custom-scrollbar">
        {history.length === 0 && !isConnecting && (
          <div className="flex-1 flex flex-col items-center justify-center text-slate-500 space-y-4">
            <div className="p-6 rounded-full bg-slate-800/30">
              <Volume2 size={40} className="opacity-20" />
            </div>
            <div className="text-center space-y-1">
              <p className="text-lg font-medium text-slate-400">Ready to Translate</p>
              <p className="text-sm opacity-50">Speak in English or Kannada</p>
            </div>
          </div>
        )}

        {isConnecting && (
          <div className="flex-1 flex flex-col items-center justify-center gap-3">
            <Loader2 className="w-8 h-8 text-emerald-500 animate-spin" />
            <p className="text-emerald-500/50 font-mono text-xs uppercase tracking-tighter">Initializing Session...</p>
          </div>
        )}

        {history.map((h, i) => (
          <div 
            key={i} 
            className={`flex flex-col gap-1 transition-all duration-300 animate-in fade-in slide-in-from-bottom-2 ${
              h.type === 'user' ? 'items-start' : 'items-end'
            }`}
          >
            <div className={`px-5 py-3.5 rounded-2xl max-w-[90%] shadow-lg border ${
              h.type === 'user' 
                ? 'bg-slate-800/80 border-slate-700 rounded-tl-none' 
                : 'bg-emerald-600/20 border-emerald-500/30 text-emerald-50 text-right rounded-tr-none'
            }`}>
              <span className={`text-[9px] font-black uppercase tracking-[0.2em] mb-1.5 block opacity-40 ${
                h.type === 'user' ? 'text-slate-300' : 'text-emerald-300'
              }`}>
                {h.type === 'user' ? 'Detected Voice' : 'Translation Output'}
              </span>
              <p className="text-lg font-medium leading-relaxed tracking-wide">
                {h.text}
                {!h.isFinal && <span className="inline-block w-1.5 h-4 ml-1 bg-emerald-500/50 animate-pulse" />}
              </p>
            </div>
          </div>
        ))}
        <div className="h-4 w-full flex-shrink-0" />
      </div>

      {/* Controls */}
      <div className="flex flex-col items-center justify-center gap-6 pb-4">
        <div className="relative group">
          <div className={`absolute -inset-4 rounded-full blur-xl transition-all duration-700 ${
            isActive ? 'bg-red-500/40 opacity-100 scale-125' : 'bg-emerald-500/20 opacity-0 group-hover:opacity-100'
          }`} />
          
          <button
            onClick={isActive ? stopSession : startSession}
            disabled={isConnecting}
            className={`relative w-24 h-24 rounded-full flex items-center justify-center transition-all duration-300 transform active:scale-95 shadow-2xl border-4 ${
              isActive 
                ? 'bg-red-500 border-red-400 rotate-0' 
                : 'bg-emerald-500 border-emerald-400 hover:scale-105'
            } disabled:opacity-20 disabled:grayscale`}
          >
            {isActive ? (
              <MicOff size={40} className="text-white animate-pulse" />
            ) : (
              <Mic size={40} className="text-white" />
            )}
          </button>
        </div>

        <div className="flex flex-col items-center gap-1">
          <span className={`text-xs font-black uppercase tracking-[0.3em] ${
            isActive ? 'text-red-400' : isConnecting ? 'text-emerald-600 animate-pulse' : 'text-slate-600'
          }`}>
            {isActive ? 'Live - Stop Translating' : isConnecting ? 'Connecting' : 'Tap to Start'}
          </span>
          {isActive && (
            <span className="text-[10px] text-slate-500 font-medium">Bilingual Mode Active</span>
          )}
        </div>
      </div>

      <style>{`
        .custom-scrollbar::-webkit-scrollbar { width: 4px; }
        .custom-scrollbar::-webkit-scrollbar-track { background: transparent; }
        .custom-scrollbar::-webkit-scrollbar-thumb { background: rgba(255,255,255,0.05); border-radius: 10px; }
        @keyframes fade-in { from { opacity: 0; transform: translateY(10px); } to { opacity: 1; transform: translateY(0); } }
      `}</style>
    </div>
  );
};

export default App;
