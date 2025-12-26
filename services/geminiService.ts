
import { GoogleGenAI, Type } from "@google/genai";
import { AnalysisResult } from "../types";

const ai = new GoogleGenAI({ apiKey: process.env.API_KEY || "" });

export const analyzeCandidate = async (
  resume: string, 
  jd: string,
  onStepUpdate: (label: string, details?: string) => void
): Promise<AnalysisResult> => {
  const model = 'gemini-3-flash-preview';

  // Step 1: Feature Extraction
  onStepUpdate("Extracting Skills", "Identifying core competencies and tech stack from resume...");
  
  // Step 2: Agentic Reasoning & Evaluation
  onStepUpdate("Semantic Matching", "Analyzing alignment between candidate experience and JD requirements...");
  
  const prompt = `
    You are an expert AI Automation Recruitment Engineer at Mindbridge. 
    Analyze the following Resume against the Job Description.
    
    RESUME:
    ${resume}
    
    JOB DESCRIPTION:
    ${jd}
    
    Perform a multi-step evaluation:
    1. Skills Alignment: Check technical skills, tools, and domain expertise.
    2. Experience Depth: Evaluate the scale and complexity of previous projects.
    3. Gap Analysis: Identify exactly what is missing or weak.
    4. Verdict Logic: Determine if they should be interviewed.
    
    Return a detailed JSON response.
  `;

  const response = await ai.models.generateContent({
    model: model,
    contents: prompt,
    config: {
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          score: { type: Type.NUMBER, description: "Match score from 0-100" },
          reasoning: { type: Type.STRING, description: "Detailed explanation of the score" },
          gapAnalysis: { 
            type: Type.ARRAY, 
            items: { type: Type.STRING },
            description: "List of missing skills or experience"
          },
          suggestedQuestions: { 
            type: Type.ARRAY, 
            items: { type: Type.STRING },
            description: "Technical questions to ask based on their specific resume"
          },
          verdict: { 
            type: Type.STRING, 
            enum: ["Hire", "Shortlist", "Reject"] 
          }
        },
        required: ["score", "reasoning", "gapAnalysis", "suggestedQuestions", "verdict"]
      }
    }
  });

  onStepUpdate("Finalizing Report", "Compiling results into a strategic summary...");
  
  try {
    return JSON.parse(response.text);
  } catch (e) {
    throw new Error("Failed to parse AI response");
  }
};
