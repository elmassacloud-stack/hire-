import express, { Request, Response } from 'express';
import {
  extractCVData,
  matchCandidateWithVacancy,
  recommendDepartmentsForCandidate,
  generateInterviewQuestionsForCandidate,
  formatGeminiError,
} from './geminiService';

export const apiRouter = express.Router();

apiRouter.use(express.json({ limit: '35mb' }));
apiRouter.use(express.urlencoded({ extended: true, limit: '35mb' }));

function sendApiError(res: Response, error: any, fallbackContextAr: string) {
  const formatted = formatGeminiError(error, fallbackContextAr);
  return res.status(formatted.statusCode).json({
    success: false,
    code: formatted.code,
    error: formatted.message,
  });
}

apiRouter.get('/health', (_req: Request, res: Response) => {
  res.json({
    status: 'ok',
    service: 'ALMASA AI CV Screening Backend',
    time: new Date().toISOString(),
    geminiConfigured: !!process.env.GEMINI_API_KEY,
  });
});

apiRouter.post('/extract-cv', async (req: Request, res: Response) => {
  try {
    const { fileBase64, mimeType, textContent, fileName, targetJobTitle, targetJobDepartment } = req.body;

    if (!fileName) {
      return res.status(400).json({ error: 'fileName is required.' });
    }

    if (!fileBase64 && !textContent) {
      return res.status(400).json({ error: 'fileBase64 or textContent is required.' });
    }

    const extractionResult = await extractCVData({
      fileBase64,
      mimeType: mimeType || 'application/pdf',
      textContent,
      fileName,
      targetJobTitle,
      targetJobDepartment,
    });

    return res.json({
      success: true,
      data: extractionResult,
    });
  } catch (error: any) {
    console.error('Error in /api/extract-cv:', error);
    return sendApiError(res, error, 'تعذر استخراج بيانات السيرة الذاتية');
  }
});

apiRouter.post('/match-candidate', async (req: Request, res: Response) => {
  try {
    const { candidate, vacancy } = req.body;

    if (!candidate || !vacancy) {
      return res.status(400).json({ error: 'Both candidate and vacancy objects are required.' });
    }

    const matchResult = await matchCandidateWithVacancy({
      candidate,
      vacancy,
    });

    return res.json({
      success: true,
      data: matchResult,
    });
  } catch (error: any) {
    console.error('Error in /api/match-candidate:', error);
    return sendApiError(res, error, 'تعذر مطابقة المرشح مع الوظيفة الشاغرة');
  }
});

apiRouter.post('/recommend-department', async (req: Request, res: Response) => {
  try {
    const { candidate, vacancies } = req.body;

    if (!candidate) {
      return res.status(400).json({ error: 'candidate object is required.' });
    }

    const placementResult = await recommendDepartmentsForCandidate({
      candidate,
      vacancies: Array.isArray(vacancies) ? vacancies : [],
    });

    return res.json({
      success: true,
      data: placementResult,
    });
  } catch (error: any) {
    console.error('Error in /api/recommend-department:', error);
    return sendApiError(res, error, 'تعذر تحليل وترشيح أنسب قسم للمرشح');
  }
});

apiRouter.post('/generate-interview-questions', async (req: Request, res: Response) => {
  try {
    const { candidate, focus, language, targetVacancy } = req.body;

    if (!candidate) {
      return res.status(400).json({ error: 'candidate object is required.' });
    }

    const guide = await generateInterviewQuestionsForCandidate({
      candidate,
      focus,
      language,
      targetVacancy: targetVacancy || null,
    });

    return res.json({
      success: true,
      data: guide,
    });
  } catch (error: any) {
    console.error('Error in /api/generate-interview-questions:', error);
    return sendApiError(res, error, 'تعذر توليد أسئلة المقابلة الشخصية');
  }
});
