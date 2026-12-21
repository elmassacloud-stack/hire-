export type UserRole = 'admin' | 'recruiter' | 'hiring_manager' | 'viewer';

export interface AuthorizedEmail {
  email: string; // lowercased email (also the Firestore doc ID in authorizedEmails)
  displayName: string;
  role: UserRole;
  department?: string;
  phone?: string;
  active: boolean;
  addedBy: string;
  uid?: string | null;
  createdAt: string;
  updatedAt: string;
  lastLogin?: string | null;
}

export interface AppUser {
  uid: string;
  displayName: string;
  email: string;
  role: UserRole;
  assignedJobIds?: string[];
  active: boolean;
  createdAt: string;
  department?: string;
  phone?: string;
  lastLogin?: string;
  addedBy?: string;
}

export type BuiltInCandidateCategory =
  | 'technical_office'
  | 'site_engineer'
  | 'document_controller'
  | 'accountant'
  | 'storekeeper'
  | 'management'
  | 'surveyor'
  | 'HR'
  | 'administrative'
  | 'security_hse'
  | 'other';

export type CandidateCategory = BuiltInCandidateCategory | (string & {});

export interface SubDepartmentItem {
  id: string;
  titleAr: string;
  titleEn?: string;
}

export interface DepartmentConfig {
  id: string;
  deptId: string;
  titleAr: string;
  titleEn?: string;
  descriptionAr?: string;
  isBuiltInOverride: boolean;
  sortOrder?: number;
  subDepartments: SubDepartmentItem[];
  createdAt: string;
  updatedAt: string;
  updatedBy: string;
}

export type RecruitmentStatus =
  | 'New Application'
  | 'Under Review'
  | 'Shortlisted'
  | 'Interview Scheduled'
  | 'Interviewed'
  | 'Offer Sent'
  | 'Hired'
  | 'Rejected';

export type ExtractionStatus = 'pending' | 'processing' | 'completed' | 'failed';

export interface ProjectExperienceItem {
  projectName: string;
  role?: string;
  clientOrLocation?: string;
  description?: string;
  duration?: string;
}

export interface ExtractedFieldMeta {
  value: any;
  sourceEvidence?: string;
  confidence?: 'high' | 'medium' | 'low';
  isAmbiguous?: boolean;
}

export type InterviewQuestionCategory = 'projects' | 'technical' | 'gaps' | 'behavioral';

export type InterviewFocusMode =
  | 'comprehensive'
  | 'technical_projects'
  | 'hr_behavioral'
  | 'leadership';

export type InterviewAnswerRating = 'pending' | 'strong' | 'acceptable' | 'weak';

export interface InterviewQuestionItem {
  id: string;
  category: InterviewQuestionCategory;
  question: string;
  cvAnchor: string;
  whatToLookFor: string;
  interviewerNote?: string;
  answerRating?: InterviewAnswerRating;
  isCustom?: boolean;
}

export interface InterviewQuestionsGuide {
  focus: InterviewFocusMode;
  language: 'ar' | 'en';
  targetRoleTitle?: string | null;
  candidateSnapshotNote?: string | null;
  questions: InterviewQuestionItem[];
  generatedAt: string;
  updatedAt: string;
}

export interface Candidate {
  id: string; // Document ID (candidateId)
  candidateId: string;
  fullName: string;
  phone: string | null;
  email: string | null;
  currentLocation: string | null;
  appliedJobId: string | null;
  appliedJobTitle: string | null;
  currentJobTitle: string | null;
  category?: CandidateCategory;
  totalExperienceYears: number | null;
  relevantExperienceYears: number | null;
  currentCompany: string | null;
  previousCompanies: string[];
  educationLevel: string | null;
  university: string | null;
  graduationYear: string | null;
  graduationGrade?: string | null;
  technicalSkills: string[];
  softwareSkills: string[];
  constructionExperience: string | null;
  projectExperience: ProjectExperienceItem[];
  certifications: string[];
  languages: string[];
  currentSalary: string | null;
  expectedSalary: string | null;
  noticePeriod: string | null;
  
  // Bilingual Search & Arabic Resume Analysis Report Fields (Executive format from CV analysis template)
  fullNameAr?: string | null;
  fullNameEn?: string | null;
  searchKeywords?: string[];
  fullNameArabic?: string | null;
  totalExperienceFormattedArabic?: string | null;
  qualificationAndUniversityArabic?: string | null;
  currentRoleAndCompanyArabic?: string | null;
  coursesAndCertificationsArabic?: string | null;
  careerHistoryWithPeriodsArabic?: string | null;
  
  // Storage & Extraction Metadata (lightweight metadata stored in `candidates`; CV files stored in Cloudflare R2)
  r2Key?: string | null;
  fileUrl?: string | null;
  fileType?: string | null;
  department?: string | null;
  cvStoragePath: string | null;
  cvOriginalFileName: string;
  cvMimeType: string;
  fileName?: string;
  mimeType?: string;
  totalChunks?: number;
  cvBase64Data?: string; // Legacy fallback only (never persisted to `candidates` for new uploads)
  cvTextExcerpt?: string;
  extractionStatus: ExtractionStatus;
  extractionConfidence: number | null; // 0-100
  extractionErrorMessage?: string | null;
  missingFields: string[];
  duplicateStatus: 'unique' | 'potential_duplicate';
  potentialDuplicateOf?: string;
  
  // Recruitment Workflow
  recruitmentStatus: RecruitmentStatus;
  hrNotes: string | null;
  assignedRecruiterId: string | null;
  interviewDate?: string | null;
  interviewerName?: string | null;
  interviewFeedback?: string | null;
  interviewerRating?: number | null; // 0-100 score assigned by interviewer
  interviewerRecommendation?: 'strongly_recommended' | 'recommended' | 'hold' | 'not_recommended' | null;
  interviewQuestionsGuide?: InterviewQuestionsGuide | null;
  
  // Audit / Time
  createdAt: string;
  updatedAt: string;
  createdBy: string;
  isDemo?: boolean;
}

export interface CandidateFileChunk {
  candidateId: string;
  index: number;
  data: string;
}

export interface JobVacancy {
  id: string; // Document ID (jobId)
  jobId: string;
  jobTitle: string;
  department: string;
  jobDescription: string;
  minimumExperience: number;
  maximumExperience: number;
  requiredQualifications: string[];
  requiredSkills: string[];
  preferredSkills: string[];
  requiredCertifications: string[];
  jobLocation: string;
  employmentType: 'Full-time' | 'Contract' | 'Part-time';
  vacancyStatus: 'active' | 'paused' | 'closed';
  createdAt: string;
  updatedAt: string;
  createdBy: string;
  isDemo?: boolean;
}

export interface CandidateMatch {
  id: string;
  matchId: string;
  candidateId: string;
  candidateName?: string;
  jobId: string;
  jobTitle?: string;
  overallMatchScore: number; // 0-100
  skillsMatch: number; // 0-100
  experienceMatch: number; // 0-100
  qualificationMatch: number; // 0-100
  mandatoryRequirementsMet: boolean;
  mandatoryRequirementsNotes: string;
  missingRequirements: string[];
  supportingEvidence: string;
  matchExplanation: string;
  suggestedInterviewQuestions: string[];
  modelVersion: string;
  evaluatedAt: string;
  evaluatedBy: string;
}

export interface DepartmentRecommendationItem {
  departmentId: CandidateCategory;
  score: number; // 0-100
  recommendedRoleTitleAr: string;
  recommendedRoleTitleEn: string;
  matchingVacancyId?: string | null;
  reasoningAr: string;
  reasoningEn: string;
  strengths: string[];
  gaps: string[];
  suggestedQuestions: string[];
}

export interface DepartmentPlacementResult {
  candidateId: string;
  bestDepartmentId: CandidateCategory;
  overallReadinessScore: number; // 0-100
  executiveSummaryAr: string;
  executiveSummaryEn: string;
  recommendations: DepartmentRecommendationItem[];
  evaluatedAt: string;
}

export interface AuditLog {
  id: string;
  eventId: string;
  actorUid: string;
  actorEmail: string;
  action:
    | 'UPLOAD_CV'
    | 'EXTRACT_CV'
    | 'EDIT_CANDIDATE'
    | 'RECLASSIFY_CANDIDATE'
    | 'CHANGE_STATUS'
    | 'MATCH_VACANCY'
    | 'DOWNLOAD_CV'
    | 'EXPORT_EXCEL'
    | 'CREATE_VACANCY'
    | 'UPDATE_VACANCY'
    | 'ARCHIVE_CANDIDATE'
    | 'RESTORE_CANDIDATE'
    | 'DELETE_CANDIDATE'
    | 'SAVE_EMPLOYEE'
    | 'DELETE_EMPLOYEE'
    | 'UPDATE_EVAL_TEMPLATE'
    | 'UPLOAD_EVALUATION_SHEET'
    | 'SAVE_EVALUATION';
  entityType: 'candidate' | 'vacancy' | 'match' | 'export' | 'user' | 'employee' | 'evaluation';
  entityId: string;
  timestamp: string;
  relevantMetadata?: Record<string, any>;
}

export interface ExtractionResultJSON {
  fullName: string;
  phone: string | null;
  email: string | null;
  currentLocation: string | null;
  appliedJobTitle: string | null;
  currentJobTitle: string | null;
  totalExperienceYears: number | null;
  relevantExperienceYears: number | null;
  currentCompany: string | null;
  previousCompanies: string[];
  educationLevel: string | null;
  university: string | null;
  graduationYear: string | null;
  graduationGrade?: string | null;
  technicalSkills: string[];
  softwareSkills: string[];
  constructionExperience: string | null;
  projectExperience: ProjectExperienceItem[];
  certifications: string[];
  languages: string[];
  currentSalary: string | null;
  expectedSalary: string | null;
  noticePeriod: string | null;
  // Bilingual search & Arabic executive report fields (always populated)
  fullNameAr?: string | null;
  fullNameEn?: string | null;
  searchKeywords?: string[];
  fullNameArabic?: string | null;
  totalExperienceFormattedArabic?: string | null;
  qualificationAndUniversityArabic?: string | null;
  currentRoleAndCompanyArabic?: string | null;
  coursesAndCertificationsArabic?: string | null;
  careerHistoryWithPeriodsArabic?: string | null;
  missingFields: string[];
  extractionConfidence: number;
  evidenceSummary: string;
}

export type Language = 'en' | 'ar';

export type FilterFieldKey =
  | 'graduationGrade'
  | 'totalExperienceYears'
  | 'relevantExperienceYears'
  | 'project'
  | 'company'
  | 'university'
  | 'educationLevel'
  | 'graduationYear'
  | 'technicalSkill'
  | 'softwareSkill'
  | 'certification'
  | 'expectedSalary'
  | 'noticePeriod'
  | 'location'
  | 'jobTitle'
  | 'recruitmentStatus'
  | 'aiScore'
  | 'interviewerRating'
  | 'interviewerRecommendation'
  | 'interviewerName';

export type FilterOperator = 'contains' | 'equals' | 'gte' | 'lte' | 'between';

export interface DynamicFilterRule {
  id: string;
  field: FilterFieldKey;
  operator: FilterOperator;
  value: string;
  valueTo?: string;
}

export type CandidateSortKey =
  | 'newest'
  | 'exp_desc'
  | 'exp_asc'
  | 'ai_desc'
  | 'interviewer_desc'
  | 'salary_asc'
  | 'salary_desc'
  | 'name_asc';

export interface FilterCriteria {
  vacancyId: string;
  jobTitle: string;
  minTotalExp: number | '';
  maxTotalExp: number | '';
  minRelExp: number | '';
  maxRelExp: number | '';
  educationLevel: string;
  graduationGrade?: string;
  university?: string;
  graduationYearFrom?: number | '';
  graduationYearTo?: number | '';
  technicalSkill: string;
  softwareSkill: string;
  certification?: string;
  constructionExperience: string;
  projectName?: string;
  previousCompany: string;
  location: string;
  recruitmentStatus: string;
  minScore: number | '';
  minInterviewerRating?: number | '';
  interviewerRecommendation?: string;
  interviewerName?: string;
  maxExpectedSalary?: number | '';
  dynamicRules?: DynamicFilterRule[];
  sortBy?: CandidateSortKey;
}

export interface RecentSearchItem {
  id: string;
  timestamp: number;
  searchQuery: string;
  filters: FilterCriteria;
  summaryLabel?: string;
}

// =============================================================
// Employee Registry & Dynamic Monthly Performance Evaluation
// =============================================================
export type EmployeeStatus = 'active' | 'on_leave' | 'suspended' | 'terminated';

export interface Employee {
  id: string; // Firestore doc ID (emp_...)
  employeeId: string;
  employeeCode: string; // Fingerprint / HR code used to match uploaded sheets
  fullName: string;
  fullNameArabic?: string | null;
  department: CandidateCategory;
  jobTitle: string;
  projectSite?: string | null;
  phone?: string | null;
  email?: string | null;
  hireDate: string; // YYYY-MM-DD
  status: EmployeeStatus;
  sourceCandidateId?: string | null;
  notes?: string | null;
  createdAt: string;
  updatedAt: string;
  createdBy: string;
}

export type CriterionCalcType = 'direct_score' | 'deduction' | 'ratio';

export interface EvaluationCriterion {
  id: string;
  nameAr: string;
  nameEn: string;
  weight: number; // Percentage weight (0..100); template sum must equal 100
  calcType: CriterionCalcType;
  /** Used when calcType === 'deduction' (points deducted from 100 per unit, e.g. 10 per absence day) */
  penaltyPerUnit?: number;
  /** Used when calcType === 'ratio' (target denominator, e.g. 26 days) or 'direct_score' max scale (e.g. 100 or 10) */
  targetValue?: number;
  unitLabelAr?: string;
  description?: string;
}

export interface DepartmentEvalTemplate {
  department: CandidateCategory; // Also Firestore doc ID
  criteria: EvaluationCriterion[];
  updatedAt: string;
  updatedBy: string;
}

export interface CriterionScoreEntry {
  criterionId: string;
  criterionNameAr: string;
  weight: number;
  calcType: CriterionCalcType;
  rawValue: number;
  score: number; // Normalized 0..100
  weightedScore: number; // (score * weight) / 100
  sourceFileName?: string | null;
  updatedAt: string;
  notes?: string | null;
}

export interface MonthlyEvaluation {
  id: string; // `${employeeId}_${month}`
  evaluationId: string;
  employeeId: string;
  employeeCode: string;
  employeeName: string;
  department: CandidateCategory;
  month: string; // YYYY-MM
  criteriaScores: Record<string, CriterionScoreEntry>;
  totalScore: number; // 0..100
  evaluatedWeightPercent: number; // 0..100 (how much of the 100% weight has been uploaded so far)
  gradeAr: string;
  uploadedSources: string[];
  notes?: string | null;
  createdAt: string;
  updatedAt: string;
  updatedBy: string;
}
