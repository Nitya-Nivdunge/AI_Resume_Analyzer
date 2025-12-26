
export interface AnalysisResult {
  candidateName: string;
  score: number;
  reasoning: string;
  strengths: string[];
  weaknesses: string[];
  gapAnalysis: string[];
  suggestedQuestions: string[];
  verdict: 'Hire' | 'Shortlist' | 'Reject';
}

export interface ComparisonResult {
  candidateA: AnalysisResult;
  candidateB: AnalysisResult;
  winner: string;
  comparativeReasoning: string;
}

export interface RankResult {
  candidates: AnalysisResult[];
  summary: string;
}
