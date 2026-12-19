import React, { useState } from 'react';
import { useLanguage } from '../../context/LanguageContext';
import { useRecruitment } from '../../context/RecruitmentContext';
import { useAuth } from '../../context/AuthContext';
import {
  Briefcase,
  Plus,
  MapPin,
  Clock,
  Award,
  Users,
  CheckCircle2,
  AlertCircle,
  Sparkles,
  RotateCcw,
  Building,
} from 'lucide-react';
import { JobVacancy } from '../../types';
import { DEMO_VACANCIES } from '../../data/demoData';

interface VacanciesViewProps {
  onFilterByVacancy: (vacancyId: string) => void;
}

export const VacanciesView: React.FC<VacanciesViewProps> = ({ onFilterByVacancy }) => {
  const { t } = useLanguage();
  const { vacancies, saveVacancy, candidates } = useRecruitment();
  const { canEditCandidates } = useAuth();

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingVacancy, setEditingVacancy] = useState<JobVacancy | null>(null);

  // Form State
  const [jobTitle, setJobTitle] = useState('');
  const [department, setDepartment] = useState('Engineering & Construction');
  const [jobLocation, setJobLocation] = useState('Riyadh, Saudi Arabia');
  const [employmentType, setEmploymentType] = useState<'Full-time' | 'Contract' | 'Part-time'>('Full-time');
  const [vacancyStatus, setVacancyStatus] = useState<'active' | 'paused' | 'closed'>('active');
  const [minExp, setMinExp] = useState(5);
  const [maxExp, setMaxExp] = useState(12);
  const [description, setDescription] = useState('');
  const [reqQualifications, setReqQualifications] = useState('');
  const [reqSkills, setReqSkills] = useState('');
  const [prefSkills, setPrefSkills] = useState('');
  const [reqCerts, setReqCerts] = useState('');

  const openCreateModal = () => {
    setEditingVacancy(null);
    setJobTitle('');
    setDepartment('Engineering & Construction');
    setJobLocation('Riyadh, Saudi Arabia');
    setEmploymentType('Full-time');
    setVacancyStatus('active');
    setMinExp(5);
    setMaxExp(12);
    setDescription('');
    setReqQualifications("Bachelor's Degree in Civil Engineering, Saudi Council of Engineers (SCE) Membership");
    setReqSkills('Site Supervision, RC Structures, Value Engineering, SBC Standards');
    setPrefSkills('Revit, AutoCAD, PMP Certification');
    setReqCerts('SCE License, OSHA Safety');
    setIsModalOpen(true);
  };

  const openEditModal = (vac: JobVacancy) => {
    setEditingVacancy(vac);
    setJobTitle(vac.jobTitle);
    setDepartment(vac.department);
    setJobLocation(vac.jobLocation);
    setEmploymentType(vac.employmentType);
    setVacancyStatus(vac.vacancyStatus);
    setMinExp(vac.minimumExperience);
    setMaxExp(vac.maximumExperience);
    setDescription(vac.jobDescription);
    setReqQualifications(vac.requiredQualifications.join(', '));
    setReqSkills(vac.requiredSkills.join(', '));
    setPrefSkills(vac.preferredSkills.join(', '));
    setReqCerts(vac.requiredCertifications.join(', '));
    setIsModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const jobId = editingVacancy ? editingVacancy.id : `vac_${Date.now()}`;
    const newVac: JobVacancy = {
      id: jobId,
      jobId,
      jobTitle,
      department,
      jobLocation,
      employmentType,
      vacancyStatus,
      minimumExperience: Number(minExp),
      maximumExperience: Number(maxExp),
      jobDescription: description,
      requiredQualifications: reqQualifications.split(',').map(s => s.trim()).filter(Boolean),
      requiredSkills: reqSkills.split(',').map(s => s.trim()).filter(Boolean),
      preferredSkills: prefSkills.split(',').map(s => s.trim()).filter(Boolean),
      requiredCertifications: reqCerts.split(',').map(s => s.trim()).filter(Boolean),
      createdAt: editingVacancy?.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      createdBy: 'hr_staff',
      isDemo: editingVacancy?.isDemo || false,
    };

    await saveVacancy(newVac);
    setIsModalOpen(false);
  };

  const handleSeedDemos = async () => {
    for (const d of DEMO_VACANCIES) {
      await saveVacancy(d);
    }
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      {/* Top Header Card */}
      <div className="almasa-card rounded-2xl p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-[#0F2942] dark:text-white tracking-tight">
            {t.vacancies.title}
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            {t.vacancies.subtitle}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={handleSeedDemos}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold border border-slate-200 dark:border-slate-700 transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>{t.vacancies.seedDemoVacancies}</span>
          </button>

          {canEditCandidates && (
            <button
              onClick={openCreateModal}
              className="flex items-center gap-2 px-4 py-2 rounded-xl bg-[#0F2942] dark:bg-sky-600 text-white hover:bg-[#173B5E] dark:hover:bg-sky-500 text-xs sm:text-sm font-bold shadow-xs transition-colors"
            >
              <Plus className="w-4 h-4 text-[#8CCCF0] dark:text-white" />
              <span>{t.vacancies.createNew}</span>
            </button>
          )}
        </div>
      </div>

      {/* Vacancies Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {vacancies.map(vac => {
          const matchingCandidates = candidates.filter(
            c => c.appliedJobId === vac.id || c.appliedJobTitle === vac.jobTitle
          );
          const accentBar =
            vac.vacancyStatus === 'active'
              ? 'bg-emerald-500'
              : vac.vacancyStatus === 'paused'
              ? 'bg-amber-500'
              : 'bg-slate-400 dark:bg-slate-600';

          return (
            <div
              key={vac.id}
              className="almasa-card almasa-card-hover rounded-2xl overflow-hidden flex flex-col justify-between"
            >
              <div className={`h-1 w-full ${accentBar}`} />
              <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="font-bold text-base text-slate-900 dark:text-white">{vac.jobTitle}</h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 flex items-center gap-1">
                        <Building className="w-3.5 h-3.5 text-slate-400" />
                        {vac.department}
                      </p>
                    </div>
                    <span
                      className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full shrink-0 ${
                        vac.vacancyStatus === 'active'
                          ? 'bg-emerald-100 dark:bg-emerald-500/20 text-emerald-800 dark:text-emerald-300'
                          : vac.vacancyStatus === 'paused'
                          ? 'bg-amber-100 dark:bg-amber-500/20 text-amber-800 dark:text-amber-300'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      {t.vacancies[vac.vacancyStatus] || vac.vacancyStatus}
                    </span>
                  </div>

                  {vac.isDemo && (
                    <span className="inline-block text-[10px] font-bold px-2 py-0.5 rounded bg-amber-50 dark:bg-amber-500/15 text-amber-900 dark:text-amber-300 border border-amber-200 dark:border-amber-500/30">
                      {t.vacancies.demoLabel}
                    </span>
                  )}

                  <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-3 leading-relaxed">
                    {vac.jobDescription}
                  </p>

                  {/* Key metadata badges */}
                  <div className="flex flex-wrap gap-2 text-[11px] text-slate-600 dark:text-slate-300">
                    <span className="flex items-center gap-1 bg-slate-50 dark:bg-[#0D1627] px-2 py-1 rounded-md border border-slate-100 dark:border-slate-800">
                      <MapPin className="w-3 h-3 text-slate-400" />
                      {vac.jobLocation}
                    </span>
                    <span className="flex items-center gap-1 bg-slate-50 dark:bg-[#0D1627] px-2 py-1 rounded-md border border-slate-100 dark:border-slate-800 tabular-nums">
                      <Clock className="w-3 h-3 text-slate-400" />
                      {vac.minimumExperience} - {vac.maximumExperience} {t.candidates.years}
                    </span>
                  </div>

                  {/* Required Skills Tags */}
                  <div>
                    <span className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider block mb-1.5">
                      Mandatory Skills:
                    </span>
                    <div className="flex flex-wrap gap-1">
                      {vac.requiredSkills.slice(0, 3).map(skill => (
                        <span
                          key={skill}
                          className="text-[10px] px-2 py-0.5 rounded bg-blue-50 dark:bg-sky-500/15 text-blue-900 dark:text-sky-300 border border-blue-100 dark:border-sky-500/25 font-semibold"
                        >
                          {skill}
                        </span>
                      ))}
                      {vac.requiredSkills.length > 3 && (
                        <span className="text-[10px] text-slate-400 dark:text-slate-500 font-bold">
                          +{vac.requiredSkills.length - 3}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Bottom card actions */}
                <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
                  <button
                    onClick={() => onFilterByVacancy(vac.id)}
                    className="flex items-center gap-1.5 text-xs font-bold text-[#0F2942] dark:text-sky-400 hover:underline tabular-nums"
                  >
                    <Users className="w-3.5 h-3.5 text-[#0F2942] dark:text-sky-400" />
                    <span>
                      {matchingCandidates.length} {t.vacancies.candidatesCount}
                    </span>
                  </button>

                  {canEditCandidates && (
                    <button
                      onClick={() => openEditModal(vac)}
                      className="text-xs font-semibold text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white px-2.5 py-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                    >
                      Edit
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Create / Edit Vacancy Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white dark:bg-[#111B2E] rounded-2xl w-full max-w-2xl max-h-[90vh] flex flex-col shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden">
            <div className="bg-[#0F2942] dark:bg-[#0B1526] text-white p-5 flex items-center justify-between border-b border-white/10">
              <h2 className="text-base font-bold">
                {editingVacancy ? 'Edit Job Vacancy' : t.vacancies.createNew}
              </h2>
              <button onClick={() => setIsModalOpen(false)} className="text-slate-300 hover:text-white p-1 rounded-lg hover:bg-white/10">
                ✕
              </button>
            </div>

            <form onSubmit={handleSave} className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-700 dark:text-slate-300 font-bold mb-1">{t.vacancies.jobTitle}</label>
                  <input
                    required
                    type="text"
                    value={jobTitle}
                    onChange={e => setJobTitle(e.target.value)}
                    placeholder="e.g. Senior Structural Engineer"
                    className="w-full p-2 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-[#131F35] text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-slate-700 dark:text-slate-300 font-bold mb-1">{t.vacancies.department}</label>
                  <input
                    required
                    type="text"
                    value={department}
                    onChange={e => setDepartment(e.target.value)}
                    placeholder="e.g. Civil & Structural Engineering"
                    className="w-full p-2 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-[#131F35] text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-slate-700 dark:text-slate-300 font-bold mb-1">{t.vacancies.location}</label>
                  <input
                    required
                    type="text"
                    value={jobLocation}
                    onChange={e => setJobLocation(e.target.value)}
                    className="w-full p-2 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-[#131F35] text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-slate-700 dark:text-slate-300 font-bold mb-1">{t.vacancies.type}</label>
                  <select
                    value={employmentType}
                    onChange={e => setEmploymentType(e.target.value as any)}
                    className="w-full p-2 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-[#131F35] text-slate-900 dark:text-slate-100"
                  >
                    <option value="Full-time">Full-time</option>
                    <option value="Contract">Contract</option>
                    <option value="Part-time">Part-time</option>
                  </select>
                </div>
                <div>
                  <label className="block text-slate-700 dark:text-slate-300 font-bold mb-1">{t.vacancies.status}</label>
                  <select
                    value={vacancyStatus}
                    onChange={e => setVacancyStatus(e.target.value as any)}
                    className="w-full p-2 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-[#131F35] text-slate-900 dark:text-slate-100"
                  >
                    <option value="active">Active</option>
                    <option value="paused">Paused</option>
                    <option value="closed">Closed</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-700 dark:text-slate-300 font-bold mb-1">{t.vacancies.minExp}</label>
                  <input
                    type="number"
                    min="0"
                    max="40"
                    value={minExp}
                    onChange={e => setMinExp(Number(e.target.value))}
                    className="w-full p-2 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-[#131F35] text-slate-900 dark:text-slate-100 tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-slate-700 dark:text-slate-300 font-bold mb-1">{t.vacancies.maxExp}</label>
                  <input
                    type="number"
                    min="0"
                    max="40"
                    value={maxExp}
                    onChange={e => setMaxExp(Number(e.target.value))}
                    className="w-full p-2 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-[#131F35] text-slate-900 dark:text-slate-100 tabular-nums"
                  />
                </div>
              </div>

              <div>
                <label className="block text-slate-700 dark:text-slate-300 font-bold mb-1">{t.vacancies.description}</label>
                <textarea
                  required
                  rows={3}
                  value={description}
                  onChange={e => setDescription(e.target.value)}
                  placeholder="Detailed job description and responsibilities..."
                  className="w-full p-2.5 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-[#131F35] text-slate-900 dark:text-slate-100"
                />
              </div>

              <div>
                <label className="block text-slate-700 dark:text-slate-300 font-bold mb-1">{t.vacancies.requiredQualifications}</label>
                <input
                  type="text"
                  value={reqQualifications}
                  onChange={e => setReqQualifications(e.target.value)}
                  className="w-full p-2 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-[#131F35] text-slate-900 dark:text-slate-100"
                />
              </div>

              <div>
                <label className="block text-slate-700 dark:text-slate-300 font-bold mb-1">{t.vacancies.requiredSkills}</label>
                <input
                  type="text"
                  value={reqSkills}
                  onChange={e => setReqSkills(e.target.value)}
                  className="w-full p-2 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-[#131F35] text-slate-900 dark:text-slate-100"
                />
              </div>

              <div>
                <label className="block text-slate-700 dark:text-slate-300 font-bold mb-1">{t.vacancies.preferredSkills}</label>
                <input
                  type="text"
                  value={prefSkills}
                  onChange={e => setPrefSkills(e.target.value)}
                  className="w-full p-2 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-[#131F35] text-slate-900 dark:text-slate-100"
                />
              </div>

              <div>
                <label className="block text-slate-700 dark:text-slate-300 font-bold mb-1">{t.vacancies.requiredCertifications}</label>
                <input
                  type="text"
                  value={reqCerts}
                  onChange={e => setReqCerts(e.target.value)}
                  className="w-full p-2 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-[#131F35] text-slate-900 dark:text-slate-100"
                />
              </div>

              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 border border-slate-300 dark:border-slate-700 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 font-semibold transition-colors"
                >
                  {t.common.cancel}
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-[#0F2942] dark:bg-sky-600 text-white rounded-xl font-bold shadow-xs hover:bg-[#173B5E] dark:hover:bg-sky-500 transition-colors"
                >
                  {t.vacancies.saveVacancy}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
