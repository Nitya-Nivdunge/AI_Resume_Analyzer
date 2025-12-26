
declare const pdfjsLib: any;
declare const mammoth: any;

pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';

export const extractTextFromPDF = async (arrayBuffer: ArrayBuffer): Promise<string> => {
  const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
  let fullText = "";
  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const content = await page.getTextContent();
    const strings = content.items.map((item: any) => item.str);
    fullText += strings.join(" ") + "\n";
  }
  return fullText;
};

export const extractTextFromDocx = async (arrayBuffer: ArrayBuffer): Promise<string> => {
  const result = await mammoth.extractRawText({ arrayBuffer });
  return result.value;
};

export const parseFile = async (file: File): Promise<string> => {
  const arrayBuffer = await file.arrayBuffer();
  if (file.type === "application/pdf") {
    return extractTextFromPDF(arrayBuffer);
  } else if (
    file.type === "application/vnd.openxmlformats-officedocument.wordprocessingml.document" || 
    file.name.endsWith(".docx")
  ) {
    return extractTextFromDocx(arrayBuffer);
  } else if (file.type === "text/plain") {
    return new TextDecoder().decode(arrayBuffer);
  } else {
    throw new Error("Unsupported file type. Please upload PDF, DOCX, or TXT.");
  }
};
