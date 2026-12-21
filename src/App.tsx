import React, { useState, useEffect } from 'react';
import { LanguageProvider, useLanguage } from './context/LanguageContext';
import { ThemeProvider } from './context/ThemeContext';
import { AuthProvider, useAuth } from './context/AuthContext';
import { RecruitmentProvider, useRecruitment } from './context/RecruitmentContext';
import { DepartmentsProvider } from './context/DepartmentsContext';
import { UploadProvider } from './context/UploadContext';
import { EvaluationProvider } from './context/EvaluationContext';
import { Header } from './components/layout/Header';
import { Sidebar, ActiveTab } from './components/layout/Sidebar';
import { DashboardView } from './components/dashboard/DashboardView';
import { UploadCenterView } from './components/upload/UploadCenterView';
import { DepartmentsView } from './components/departments/DepartmentsView';
import { CandidatesView } from './components/candidates/CandidatesView';
import { PipelineView } from './components/pipeline/PipelineView';
import { VacanciesView } from './components/vacancies/VacanciesView';
import { MatchingView } from './components/matching/MatchingView';
import { EvaluationsView } from './components/evaluations/EvaluationsView';
import { ExportView } from './components/exports/ExportView';
import { AuditView } from './components/audit/AuditView';
import { UsersView } from './components/users/UsersView';
import { CandidateDetailModal } from './components/candidates/CandidateDetailModal';
import { LoginView } from './components/auth/LoginView';
import { Candidate } from './types';
import { Loader2 } from 'lucide-react';
import almasaSquareLogo from './assets/images/almasa_square_icon_1796899592236.jpg';

const MainContent: React.FC = () => {
  const { language } = useLanguage();
  const { loading: authLoading, currentUser, isAdmin } = useAuth();
  const { loading: dataLoading, setFilters, candidates } = useRecruitment();

  const [activeTab, setActiveTab] = useState<ActiveTab>('dashboard');
  const [sidebarOpen, setSidebarOpen] = useState<boolean>(false);
  const [inspectedCandidate, setInspectedCandidate] = useState<Candidate | null>(null);
  const [modalInitialSection, setModalInitialSection] = useState<'interview_questions' | 'cv_preview' | null>(null);
  const [matchingCandidate, setMatchingCandidate] = useState<Candidate | null>(null);

  const liveInspectedCandidate = inspectedCandidate
    ? candidates.find(
        c => c.id === inspectedCandidate.id || c.candidateId === inspectedCandidate.candidateId
      ) || inspectedCandidate
    : null;

  useEffect(() => {
    if (activeTab === 'users' && currentUser && !isAdmin) {
      setActiveTab('dashboard');
    }
  }, [activeTab, currentUser, isAdmin]);

  if (authLoading) {
    return (
      <div className="min-h-screen bg-[#090F1A] flex flex-col items-center justify-center p-4">
        <div className="w-16 h-16 rounded-2xl overflow-hidden bg-white shadow-2xl shadow-black/50 ring-2 ring-white/25 mb-5">
          <img
            src={almasaSquareLogo}
            alt="AL MASA Construction & Design"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover select-none"
          />
        </div>
        <div className="flex items-center gap-2 text-white">
          <Loader2 className="w-4 h-4 animate-spin text-[#8CCCF0]" />
          <p className="font-bold text-sm tracking-tight">ALMASA HIRING</p>
        </div>
        <p className="text-xs text-slate-400 mt-1">Authenticating secure session...</p>
      </div>
    );
  }

  // If no user is logged in, show the branded Invite-Only Login Portal
  if (!currentUser) {
    return <LoginView />;
  }

  if (dataLoading) {
    return (
      <div className="min-h-screen bg-[#F4F6F9] dark:bg-[#090F1A] flex flex-col items-center justify-center p-4 transition-colors">
        <div className="w-16 h-16 rounded-2xl overflow-hidden bg-white shadow-xl ring-1 ring-slate-200 dark:ring-white/20 mb-5">
          <img
            src={almasaSquareLogo}
            alt="AL MASA Construction & Design"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover select-none"
          />
        </div>
        <div className="flex items-center gap-2 text-[#0F2942] dark:text-slate-100">
          <Loader2 className="w-4 h-4 animate-spin text-sky-500 dark:text-[#8CCCF0]" />
          <p className="font-bold text-sm tracking-tight">ALMASA HIRING</p>
        </div>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">Connecting to Firestore & Initializing Services...</p>
      </div>
    );
  }

  const handleFilterByVacancy = (vacancyId: string) => {
    setFilters(prev => ({ ...prev, vacancyId }));
    setActiveTab('candidates');
  };

  const handleOpenMatchModal = (cand: Candidate) => {
    setMatchingCandidate(cand);
    setActiveTab('matching');
  };

  const handleOpenCandidate = (
    cand: Candidate,
    focusSection: 'interview_questions' | 'cv_preview' | null = null
  ) => {
    setModalInitialSection(focusSection);
    setInspectedCandidate(cand);
  };

  return (
    <div className="h-screen bg-[#F4F6F9] dark:bg-[#090F1A] text-slate-900 dark:text-slate-100 flex flex-col selection:bg-sky-200 selection:text-[#0F2942] dark:selection:bg-sky-500/30 dark:selection:text-sky-100 overflow-hidden transition-colors duration-200">
      {/* Top Corporate Header */}
      <Header
        onToggleSidebar={() => setSidebarOpen(!sidebarOpen)}
        onSelectCandidate={cand => handleOpenCandidate(cand, null)}
        onViewCandidateCv={cand => handleOpenCandidate(cand, 'cv_preview')}
      />

      {/* Main Layout Area */}
      <div className="flex-1 flex overflow-hidden relative">
        {/* Navigation Sidebar */}
        <Sidebar
          activeTab={activeTab}
          setActiveTab={setActiveTab}
          isOpen={sidebarOpen}
          onClose={() => setSidebarOpen(false)}
        />

        {/* Dynamic Content Views with Independent Scrolling */}
        <main className="flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8 min-w-0">
          <div className="max-w-7xl mx-auto">
            {activeTab === 'dashboard' && (
              <div className="space-y-6">
                {/* الجزء العلوي للـ Dashboard يُمكن تثبيته أو جعله ثابتاً */}
                <DashboardView
                  onNavigate={tab => setActiveTab(tab)}
                  onSelectCandidate={cand => handleOpenCandidate(cand, null)}
                />
              </div>
            )}

            {activeTab === 'upload' && <UploadCenterView />}

            {activeTab === 'candidates' && (
              <CandidatesView
                onSelectCandidate={cand => handleOpenCandidate(cand, null)}
                onOpenMatchModal={cand => handleOpenMatchModal(cand)}
              />
            )}

            {activeTab === 'pipeline' && (
              <PipelineView
                onSelectCandidate={cand => handleOpenCandidate(cand, null)}
                onOpenInterviewQuestions={cand => handleOpenCandidate(cand, 'interview_questions')}
              />
            )}

            {activeTab === 'vacancies' && (
              <VacanciesView
                onFilterByVacancy={vacId => handleFilterByVacancy(vacId)}
              />
            )}

            {activeTab === 'departments' && <DepartmentsView />}

            {activeTab === 'matching' && (
              <MatchingView initialCandidate={matchingCandidate} />
            )}

            {activeTab === 'evaluations' && <EvaluationsView />}

            {activeTab === 'exports' && <ExportView />}

            {activeTab === 'audit' && isAdmin && <AuditView />}

            {activeTab === 'users' && isAdmin && <UsersView />}
          </div>
        </main>
      </div>

      {/* Candidate Dossier & Edit Modal */}
      {liveInspectedCandidate && (
        <CandidateDetailModal
          candidate={liveInspectedCandidate}
          initialFocusSection={modalInitialSection}
          onClose={() => {
            setInspectedCandidate(null);
            setModalInitialSection(null);
          }}
          onOpenMatchModal={cand => handleOpenMatchModal(cand)}
        />
      )}
    </div>
  );
};

export default function App() {
  return (
    <ThemeProvider>
      <LanguageProvider>
        <AuthProvider>
          <RecruitmentProvider>
            <DepartmentsProvider>
              <UploadProvider>
                <EvaluationProvider>
                  <MainContent />
                </EvaluationProvider>
              </UploadProvider>
            </DepartmentsProvider>
          </RecruitmentProvider>
        </AuthProvider>
      </LanguageProvider>
    </ThemeProvider>
  );
}