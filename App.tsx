import React, { useState, useRef, useMemo } from 'react';
import { GoogleGenAI, Type } from "@google/genai";
import { AnalysisResult, ComparisonResult, RankResult } from './types';
import { parseFile } from './utils/fileParser';

const ai = new GoogleGenAI({ apiKey: process.env.API_KEY || "" });

const App: React.FC = () => {
  const [activeTab, setActiveTab] = useState<'single' | 'compare' | 'rank'>('single');
  const [jd, setJd] = useState('');
  const [loading, setLoading] = useState(false);
  
  // Files State
  const [resumeA, setResumeA] = useState<File | null>(null);
  const [resumeB, setResumeB] = useState<File | null>(null);
  const [bulkResumes, setBulkResumes] = useState<File[]>([]);
  
  // Results State
  const [singleResult, setSingleResult] = useState<AnalysisResult | null>(null);
  const [comparisonResult, setComparisonResult] = useState<ComparisonResult | null>(null);
  const [rankResults, setRankResults] = useState<RankResult | null>(null);
  const [selectedRankedCandidate, setSelectedRankedCandidate] = useState<AnalysisResult | null>(null);
  
  const [stepLabel, setStepLabel] = useState('');

  const fileInputARef = useRef<HTMLInputElement>(null);
  const fileInputBRef = useRef<HTMLInputElement>(null);
  const fileInputBulkRef = useRef<HTMLInputElement>(null);

  const handleProcess = async () => {
    if (!jd) return alert("Please provide a Job Description.");
    
    setLoading(true);
    setStepLabel("Initializing AI Engine...");
    setSingleResult(null);
    setComparisonResult(null);
    setRankResults(null);
    setSelectedRankedCandidate(null);

    try {
      const model = 'gemini-3-flash-preview';

      if (activeTab === 'single') {
        if (!resumeA) throw new Error("Please upload a resume.");
        setStepLabel("Parsing Document...");
        const text = await parseFile(resumeA);
        setStepLabel("Analyzing Professional Fit...");
        
        const response = await ai.models.generateContent({
          model,
          contents: `Evaluate this candidate for the JD. Candidate: ${resumeA.name}. RESUME: ${text}. JD: ${jd}`,
          config: {
            responseMimeType: "application/json",
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                candidateName: { type: Type.STRING },
                score: { type: Type.NUMBER },
                reasoning: { type: Type.STRING },
                strengths: { type: Type.ARRAY, items: { type: Type.STRING } },
                weaknesses: { type: Type.ARRAY, items: { type: Type.STRING } },
                gapAnalysis: { type: Type.ARRAY, items: { type: Type.STRING } },
                suggestedQuestions: { type: Type.ARRAY, items: { type: Type.STRING } },
                verdict: { type: Type.STRING, enum: ["Hire", "Shortlist", "Reject"] }
              },
              required: ["candidateName", "score", "reasoning", "strengths", "weaknesses", "gapAnalysis", "suggestedQuestions", "verdict"]
            }
          }
        });
        setSingleResult(JSON.parse(response.text || "{}"));

      } else if (activeTab === 'compare') {
        if (!resumeA || !resumeB) throw new Error("Please upload two resumes.");
        setStepLabel("Parsing Documents...");
        const textA = await parseFile(resumeA);
        const textB = await parseFile(resumeB);
        setStepLabel("Performing Comparative Logic...");

        const response = await ai.models.generateContent({
          model,
          contents: `Compare Candidate A (${resumeA.name}) and Candidate B (${resumeB.name}) for the JD: ${jd}. Candidate A: ${textA}. Candidate B: ${textB}.`,
          config: {
            responseMimeType: "application/json",
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                candidateA: { type: Type.OBJECT, properties: { score: { type: Type.NUMBER }, verdict: { type: Type.STRING }, strengths: { type: Type.ARRAY, items: { type: Type.STRING } }, weaknesses: { type: Type.ARRAY, items: { type: Type.STRING } }, reasoning: { type: Type.STRING }, candidateName: { type: Type.STRING }, suggestedQuestions: { type: Type.ARRAY, items: { type: Type.STRING } }, gapAnalysis: { type: Type.ARRAY, items: { type: Type.STRING } } } },
                candidateB: { type: Type.OBJECT, properties: { score: { type: Type.NUMBER }, verdict: { type: Type.STRING }, strengths: { type: Type.ARRAY, items: { type: Type.STRING } }, weaknesses: { type: Type.ARRAY, items: { type: Type.STRING } }, reasoning: { type: Type.STRING }, candidateName: { type: Type.STRING }, suggestedQuestions: { type: Type.ARRAY, items: { type: Type.STRING } }, gapAnalysis: { type: Type.ARRAY, items: { type: Type.STRING } } } },
                winner: { type: Type.STRING },
                comparativeReasoning: { type: Type.STRING }
              },
              required: ["candidateA", "candidateB", "winner", "comparativeReasoning"]
            }
          }
        });
        setComparisonResult(JSON.parse(response.text || "{}"));

      } else if (activeTab === 'rank') {
        if (bulkResumes.length === 0) throw new Error("Please upload resumes to rank.");
        setStepLabel(`Processing ${bulkResumes.length} candidates...`);
        
        const candidatesData = await Promise.all(bulkResumes.map(async (file) => ({
          name: file.name,
          text: await parseFile(file)
        })));

        const response = await ai.models.generateContent({
          model,
          contents: `Rank these candidates for the following JD: ${jd}. Candidates: ${JSON.stringify(candidatesData)}`,
          config: {
            responseMimeType: "application/json",
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                candidates: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      candidateName: { type: Type.STRING },
                      score: { type: Type.NUMBER },
                      reasoning: { type: Type.STRING },
                      strengths: { type: Type.ARRAY, items: { type: Type.STRING } },
                      weaknesses: { type: Type.ARRAY, items: { type: Type.STRING } },
                      gapAnalysis: { type: Type.ARRAY, items: { type: Type.STRING } },
                      suggestedQuestions: { type: Type.ARRAY, items: { type: Type.STRING } },
                      verdict: { type: Type.STRING }
                    }
                  }
                },
                summary: { type: Type.STRING }
              },
              required: ["candidates", "summary"]
            }
          }
        });
        const parsed = JSON.parse(response.text || "{}");
        // Sort by score descending
        parsed.candidates.sort((a: any, b: any) => b.score - a.score);
        setRankResults(parsed);
      }
    } catch (err: any) {
      alert(err.message || "An error occurred.");
    } finally {
      setLoading(false);
    }
  };

  const Gauge = ({ score, size = "md" }: { score: number, size?: "sm" | "md" | "lg" }) => {
    const radius = size === "lg" ? 45 : 35;
    const circumference = 2 * Math.PI * radius;
    const offset = circumference - (score / 100) * circumference;
    const color = score > 80 ? "#10b981" : score > 60 ? "#f59e0b" : "#ef4444";

    return (
      <div className="relative flex items-center justify-center">
        <svg className={`${size === "lg" ? "w-32 h-32" : "w-24 h-24"} -rotate-90`}>
          <circle cx="50%" cy="50%" r={radius} fill="transparent" stroke="rgba(255,255,255,0.05)" strokeWidth="8" />
          <circle 
            cx="50%" cy="50%" r={radius} fill="transparent" stroke={color} 
            strokeWidth="8" strokeDasharray={circumference} strokeDashoffset={offset}
            strokeLinecap="round" className="transition-all duration-1000 ease-out"
          />
        </svg>
        <div className="absolute flex flex-col items-center">
          <span className={`${size === "lg" ? "text-3xl" : "text-xl"} font-black`}>{score}%</span>
          <span className="text-[10px] text-gray-500 font-bold uppercase tracking-tighter">Match</span>
        </div>
      </div>
    );
  };

  const AnalysisCard = ({ data, isSubCard = false }: { data: AnalysisResult, isSubCard?: boolean }) => (
    <div className={`glass-panel rounded-3xl overflow-hidden ${isSubCard ? 'p-6' : 'p-8'} animate-in fade-in zoom-in duration-500`}>
      <div className="flex flex-col md:flex-row gap-8 items-start">
        <div className="flex-shrink-0">
          <Gauge score={data.score} size={isSubCard ? "md" : "lg"} />
        </div>
        <div className="flex-grow space-y-4">
          <div className="flex justify-between items-start">
            <div>
              <h3 className="text-2xl font-extrabold text-white leading-tight">{data.candidateName || "Candidate Profile"}</h3>
              <div className="flex gap-2 mt-2">
                <span className={`px-3 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider ${
                  data.verdict === 'Hire' ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20' : 
                  data.verdict === 'Shortlist' ? 'bg-amber-500/10 text-amber-400 border border-amber-500/20' : 'bg-rose-500/10 text-rose-400 border border-rose-500/20'
                }`}>
                  {data.verdict}
                </span>
              </div>
            </div>
          </div>
          <p className="text-sm text-gray-400 leading-relaxed font-medium italic opacity-80">"{data.reasoning}"</p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mt-10">
        <div className="space-y-4">
          <div className="flex items-center gap-2 text-emerald-400">
            <i className="fas fa-arrow-trend-up text-sm"></i>
            <h4 className="text-xs font-black uppercase tracking-[0.2em]">Core Strengths</h4>
          </div>
          <div className="grid grid-cols-1 gap-2">
            {data.strengths.map((s, i) => (
              <div key={i} className="bg-emerald-500/5 border border-emerald-500/10 p-3 rounded-xl text-xs text-emerald-100/70 flex gap-3">
                <span className="text-emerald-500">•</span> {s}
              </div>
            ))}
          </div>
        </div>
        <div className="space-y-4">
          <div className="flex items-center gap-2 text-rose-400">
            <i className="fas fa-arrow-trend-down text-sm"></i>
            <h4 className="text-xs font-black uppercase tracking-[0.2em]">Critical Gaps</h4>
          </div>
          <div className="grid grid-cols-1 gap-2">
            {data.weaknesses.map((w, i) => (
              <div key={i} className="bg-rose-500/5 border border-rose-500/10 p-3 rounded-xl text-xs text-rose-100/70 flex gap-3">
                <span className="text-rose-500">•</span> {w}
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="mt-8 pt-8 border-t border-white/5">
        <h4 className="text-xs font-black text-gray-500 uppercase tracking-[0.2em] mb-4">Strategic Interview Prompts</h4>
        <div className="space-y-3">
          {data.suggestedQuestions.map((q, i) => (
            <div key={i} className="group flex items-start gap-4 p-4 bg-white/2 rounded-2xl hover:bg-indigo-500/10 transition-colors border border-transparent hover:border-indigo-500/20">
              <span className="w-8 h-8 rounded-full bg-indigo-500/20 flex items-center justify-center text-xs font-black text-indigo-400">Q{i+1}</span>
              <p className="text-xs text-gray-300 flex-grow leading-relaxed">{q}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex flex-col">
      {/* Header */}
      <nav className="glass-panel sticky top-0 z-50 px-8 py-4 flex justify-between items-center border-b border-white/5">
        <div className="flex items-center gap-3 group cursor-pointer">
          <div className="w-10 h-10 accent-gradient rounded-xl flex items-center justify-center shadow-lg shadow-indigo-500/20 group-hover:scale-110 transition-transform">
            <i className="fas fa-bolt-lightning text-white text-lg"></i>
          </div>
          <div>
            <span className="text-lg font-black tracking-tight block">TALENTFLOW <span className="text-indigo-500">AI</span></span>
            <span className="text-[10px] text-gray-500 font-bold uppercase tracking-[0.3em] block leading-none">Intelligence Engine</span>
          </div>
        </div>

        <div className="flex bg-gray-900/50 p-1 rounded-2xl border border-white/5">
          {(['single', 'compare', 'rank'] as const).map((tab) => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={`px-6 py-2 rounded-xl text-xs font-black uppercase tracking-widest transition-all ${
                activeTab === tab ? 'bg-indigo-600 text-white shadow-lg' : 'text-gray-500 hover:text-gray-300'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>
      </nav>

      <main className="flex-grow p-8 max-w-7xl mx-auto w-full grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Left Sidebar: Controls */}
        <div className="lg:col-span-4 space-y-6">
          <div className="glass-panel p-6 rounded-3xl space-y-6">
            <div className="space-y-2">
              <label className="text-[10px] font-black uppercase tracking-widest text-gray-500">Requirement Context</label>
              <textarea 
                className="w-full h-40 bg-black/40 border border-white/5 rounded-2xl p-4 text-sm focus:ring-2 focus:ring-indigo-500 outline-none transition-all placeholder:text-gray-700"
                placeholder="Paste Job Description, goals, or core competencies required..."
                value={jd}
                onChange={(e) => setJd(e.target.value)}
              />
            </div>

            <div className="space-y-4">
              <label className="text-[10px] font-black uppercase tracking-widest text-gray-500">Document Ingestion</label>
              
              {activeTab === 'single' && (
                <div onClick={() => fileInputARef.current?.click()} className="drop-zone p-10 rounded-2xl text-center cursor-pointer">
                  <input type="file" ref={fileInputARef} className="hidden" accept=".pdf,.docx,.txt" onChange={(e) => setResumeA(e.target.files?.[0] || null)} />
                  <i className={`fas ${resumeA ? 'fa-file-circle-check text-indigo-500' : 'fa-upload text-gray-700'} text-3xl mb-4`}></i>
                  <p className="text-xs font-bold text-gray-500">{resumeA ? resumeA.name : 'Primary Resume'}</p>
                </div>
              )}

              {activeTab === 'compare' && (
                <div className="grid grid-cols-1 gap-4">
                  <div onClick={() => fileInputARef.current?.click()} className="drop-zone p-6 rounded-2xl text-center cursor-pointer">
                    <input type="file" ref={fileInputARef} className="hidden" accept=".pdf,.docx,.txt" onChange={(e) => setResumeA(e.target.files?.[0] || null)} />
                    <p className="text-xs font-bold text-gray-500">{resumeA ? resumeA.name : 'Upload Candidate A'}</p>
                  </div>
                  <div onClick={() => fileInputBRef.current?.click()} className="drop-zone p-6 rounded-2xl text-center cursor-pointer">
                    <input type="file" ref={fileInputBRef} className="hidden" accept=".pdf,.docx,.txt" onChange={(e) => setResumeB(e.target.files?.[0] || null)} />
                    <p className="text-xs font-bold text-gray-500">{resumeB ? resumeB.name : 'Upload Candidate B'}</p>
                  </div>
                </div>
              )}

              {activeTab === 'rank' && (
                <div className="space-y-4">
                  <div onClick={() => fileInputBulkRef.current?.click()} className="drop-zone p-8 rounded-2xl text-center cursor-pointer">
                    <input type="file" ref={fileInputBulkRef} className="hidden" multiple accept=".pdf,.docx,.txt" onChange={(e) => setBulkResumes(Array.from(e.target.files || []))} />
                    <i className="fas fa-layer-group text-3xl mb-4 text-gray-700"></i>
                    <p className="text-xs font-bold text-gray-500">
                      {bulkResumes.length > 0 ? `${bulkResumes.length} Files Selected` : 'Batch Upload (5+ Files)'}
                    </p>
                  </div>
                  {bulkResumes.length > 0 && (
                    <div className="flex flex-wrap gap-2 max-h-32 overflow-y-auto">
                      {bulkResumes.map((f, i) => (
                        <span key={i} className="text-[10px] px-2 py-1 bg-white/5 rounded-lg border border-white/5 truncate max-w-[120px]">{f.name}</span>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            <button 
              onClick={handleProcess}
              disabled={loading || !jd}
              className="w-full py-4 accent-gradient rounded-2xl font-black text-xs uppercase tracking-[0.3em] shadow-xl shadow-indigo-500/20 hover:scale-[1.02] active:scale-95 transition-all disabled:opacity-20 disabled:grayscale"
            >
              {loading ? <i className="fas fa-spinner fa-spin mr-2"></i> : <i className="fas fa-brain mr-2"></i>}
              Initialize Intelligence
            </button>
          </div>
        </div>

        {/* Right Content: Output */}
        <div className="lg:col-span-8 space-y-8">
          {loading ? (
            <div className="h-full glass-panel rounded-3xl flex flex-col items-center justify-center p-20 text-center animate-pulse-soft">
              <div className="relative mb-8">
                <div className="w-24 h-24 border-4 border-indigo-500/20 border-t-indigo-500 rounded-full animate-spin"></div>
                <i className="fas fa-atom absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 text-indigo-500 text-2xl"></i>
              </div>
              <h2 className="text-xl font-black uppercase tracking-widest text-indigo-500 mb-2">{stepLabel}</h2>
              <p className="text-xs text-gray-500 font-medium">Neural engine is cross-referencing multi-dimensional data points...</p>
            </div>
          ) : !singleResult && !comparisonResult && !rankResults ? (
            <div className="h-full glass-panel rounded-3xl flex flex-col items-center justify-center p-20 text-center opacity-50">
              <i className="fas fa-microchip text-6xl text-gray-800 mb-6 float-anim"></i>
              <h2 className="text-2xl font-black text-gray-700">AWAITING SYSTEM DATA</h2>
              <p className="text-sm text-gray-600 max-w-sm mx-auto mt-4 font-medium leading-relaxed">
                Feed the engine with job context and candidate files to start the intelligence processing cycle.
              </p>
            </div>
          ) : (
            <div className="space-y-8">
              {/* Single Result View */}
              {activeTab === 'single' && singleResult && <AnalysisCard data={singleResult} />}

              {/* Comparison Result View */}
              {activeTab === 'compare' && comparisonResult && (
                <div className="space-y-8">
                  <div className="glass-panel p-8 rounded-3xl accent-gradient text-white shadow-2xl">
                    <div className="flex items-center gap-6">
                      <div className="w-16 h-16 bg-white/20 rounded-2xl flex items-center justify-center text-3xl">
                        <i className="fas fa-trophy"></i>
                      </div>
                      <div>
                        <h3 className="text-sm font-black uppercase tracking-[0.3em] opacity-70">Winner Selected</h3>
                        <p className="text-2xl font-black">{comparisonResult.winner}</p>
                      </div>
                    </div>
                    <p className="mt-6 text-sm leading-relaxed opacity-90 font-medium italic border-t border-white/10 pt-6">
                      {comparisonResult.comparativeReasoning}
                    </p>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                    <AnalysisCard data={comparisonResult.candidateA} isSubCard />
                    <AnalysisCard data={comparisonResult.candidateB} isSubCard />
                  </div>
                </div>
              )}

              {/* Ranking Result View */}
              {activeTab === 'rank' && rankResults && (
                <div className="space-y-8">
                  <div className="glass-panel p-8 rounded-3xl overflow-hidden relative">
                    <div className="absolute top-0 right-0 p-8 opacity-5">
                      <i className="fas fa-list-ol text-9xl"></i>
                    </div>
                    <h3 className="text-xs font-black uppercase tracking-[0.3em] text-indigo-500 mb-6 flex items-center gap-2">
                      <i className="fas fa-ranking-star"></i> Intelligence Ranking Leaderboard
                    </h3>
                    <div className="space-y-3">
                      {rankResults.candidates.map((cand, i) => (
                        <div 
                          key={i} 
                          onClick={() => setSelectedRankedCandidate(cand)}
                          className={`group flex items-center gap-6 p-5 rounded-2xl border cursor-pointer transition-all ${
                            selectedRankedCandidate?.candidateName === cand.candidateName 
                            ? 'bg-indigo-600 border-indigo-500 shadow-xl' 
                            : 'bg-white/2 border-white/5 hover:bg-white/5'
                          }`}
                        >
                          <div className={`w-10 h-10 rounded-xl flex items-center justify-center font-black text-sm ${
                            i === 0 ? 'bg-amber-500 text-amber-950' : i === 1 ? 'bg-gray-300 text-gray-900' : 'bg-white/10 text-gray-400'
                          }`}>
                            #{i + 1}
                          </div>
                          <div className="flex-grow">
                            <h4 className="text-sm font-black tracking-tight">{cand.candidateName}</h4>
                            <div className="flex items-center gap-4 mt-1">
                              <div className="h-1.5 w-32 bg-white/10 rounded-full overflow-hidden">
                                <div className="h-full accent-gradient transition-all duration-1000" style={{ width: `${cand.score}%` }}></div>
                              </div>
                              <span className="text-[10px] font-black opacity-60">{cand.score}% Alignment</span>
                            </div>
                          </div>
                          <div className="text-right">
                             <span className="text-[10px] font-black uppercase tracking-widest block opacity-40 mb-1">Status</span>
                             <span className={`text-[10px] font-black uppercase ${cand.score > 80 ? 'text-emerald-400' : 'text-amber-400'}`}>{cand.verdict}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                    <div className="mt-8 p-6 bg-white/2 rounded-2xl border border-white/5">
                      <h4 className="text-[10px] font-black uppercase tracking-widest text-gray-500 mb-2">Executive Summary</h4>
                      <p className="text-xs text-gray-400 leading-relaxed italic">{rankResults.summary}</p>
                    </div>
                  </div>

                  {selectedRankedCandidate && (
                    <div className="animate-in slide-in-from-bottom-8 duration-500">
                      <h3 className="text-xs font-black uppercase tracking-[0.3em] text-gray-500 mb-4 px-4">Detailed Intelligence Profile</h3>
                      <AnalysisCard data={selectedRankedCandidate} />
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </main>

      <footer className="mt-20 border-t border-white/5 p-12 bg-[#080A0E] text-center space-y-4">
        <div className="flex justify-center gap-8 opacity-20">
          <i className="fab fa-aws text-2xl"></i>
          <i className="fab fa-google text-2xl"></i>
          <i className="fab fa-github text-2xl"></i>
          <i className="fab fa-react text-2xl"></i>
        </div>
        <p className="text-[10px] font-black uppercase tracking-[0.5em] text-gray-600">
          TalentFlow AI • Autonomous Recruitment Framework v2.1.0
        </p>
      </footer>
    </div>
  );
};

export default App;