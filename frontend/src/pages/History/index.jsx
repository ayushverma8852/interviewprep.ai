import React, { useState, useEffect } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Search, RotateCcw, FileText, Trash2, ExternalLink, Play, ListChecks } from 'lucide-react';
import { useInterview } from '../../context/InterviewContext';
import { useToast } from '../../context/ToastContext';
import mcqService from '../../services/mcqService';
import PageHeader from '../../components/common/PageHeader';
import Card from '../../components/common/Card';
import Badge from '../../components/common/Badge';
import Button from '../../components/common/Button';
import ConfirmDialog from '../../components/common/ConfirmDialog';
import EmptyState from '../../components/common/EmptyState';
import AlertBanner from '../../components/common/AlertBanner';
import FormInput from '../../components/common/FormInput';
import FormSelect from '../../components/common/FormSelect';
import LoadingSpinner from '../../components/common/LoadingSpinner';

export default function History() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { toast } = useToast();
  const {
    history,
    isHistoryLoading,
    historyError,
    deleteHistoryItem,
    clearAllHistory,
    fetchAndLoadEvaluation,
    resumeInterview,
  } = useInterview();

  const [historyMode, setHistoryMode] = useState(() =>
    searchParams.get('mode') === 'mcq' ? 'mcq' : 'interview'
  );
  const [mcqAttempts, setMcqAttempts] = useState([]);
  const [isMcqLoading, setIsMcqLoading] = useState(false);
  const [mcqError, setMcqError] = useState('');
  const [mcqToDelete, setMcqToDelete] = useState(null);

  const [searchTerm, setSearchTerm] = useState(() => searchParams.get('q') || '');
  const [techFilter, setTechFilter] = useState('all');
  const [difficultyFilter, setDifficultyFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [itemToDelete, setItemToDelete] = useState(null);
  const [showClearAllModal, setShowClearAllModal] = useState(false);
  const [reportError, setReportError] = useState('');
  const [isMutating, setIsMutating] = useState(false);

  useEffect(() => {
    const q = searchParams.get('q');
    if (q !== null) setSearchTerm(q);
    if (searchParams.get('mode') === 'mcq') setHistoryMode('mcq');
  }, [searchParams]);

  useEffect(() => {
    if (historyMode !== 'mcq') return undefined;
    let mounted = true;
    setIsMcqLoading(true);
    setMcqError('');
    mcqService
      .getAttempts()
      .then((list) => {
        if (mounted) setMcqAttempts(Array.isArray(list) ? list : []);
      })
      .catch((err) => {
        if (mounted) setMcqError(err?.message || 'Unable to load MCQ quiz history.');
      })
      .finally(() => {
        if (mounted) setIsMcqLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, [historyMode]);

  const filteredMcqAttempts = mcqAttempts.filter((item) => {
    const q = searchTerm.toLowerCase();
    const matchesSearch =
      !q ||
      (item.subject || '').toLowerCase().includes(q) ||
      (item.topic || '').toLowerCase().includes(q) ||
      (item.difficulty || '').toLowerCase().includes(q);
    const matchesDiff =
      difficultyFilter === 'all' ||
      (item.difficulty || '').toLowerCase() === difficultyFilter.toLowerCase();
    const matchesStatus =
      statusFilter === 'all' ||
      (item.status || 'COMPLETED').toLowerCase() === statusFilter.toLowerCase();
    return matchesSearch && matchesDiff && matchesStatus;
  });

  const confirmDeleteMcq = async () => {
    if (!mcqToDelete) return;
    setIsMutating(true);
    setMcqError('');
    try {
      await mcqService.deleteAttempt(mcqToDelete.attemptId);
      setMcqAttempts((prev) => prev.filter((a) => a.attemptId !== mcqToDelete.attemptId));
      toast.success('MCQ quiz attempt deleted.');
      setMcqToDelete(null);
    } catch (err) {
      setMcqError(err?.message || 'Failed to delete MCQ quiz attempt.');
      setMcqToDelete(null);
    } finally {
      setIsMutating(false);
    }
  };

  const filteredHistory = history.filter((item) => {
    const q = searchTerm.toLowerCase();
    const matchesSearch =
      !q ||
      (item.roleTitle || '').toLowerCase().includes(q) ||
      (item.technology || '').toLowerCase().includes(q) ||
      (item.interviewType || '').toLowerCase().includes(q) ||
      (item.topicsCovered || []).some((t) => t.toLowerCase().includes(q));

    const matchesTech =
      techFilter === 'all' ||
      (item.technology || '').toLowerCase() === techFilter.toLowerCase();

    const matchesDiff =
      difficultyFilter === 'all' ||
      (item.difficulty || '').toLowerCase() === difficultyFilter.toLowerCase();

    const matchesStatus =
      statusFilter === 'all' ||
      (item.status || 'COMPLETED').toLowerCase() === statusFilter.toLowerCase();

    return matchesSearch && matchesTech && matchesDiff && matchesStatus;
  });

  const hasActiveFilters =
    searchTerm.trim() !== '' ||
    techFilter !== 'all' ||
    difficultyFilter !== 'all' ||
    statusFilter !== 'all';

  const resetFilters = () => {
    setSearchTerm('');
    setTechFilter('all');
    setDifficultyFilter('all');
    setStatusFilter('all');
  };

  const handleViewResults = async (item) => {
    setReportError('');
    try {
      if (item.status === 'IN_PROGRESS') {
        await resumeInterview(item.id);
        navigate('/interview-session');
        return;
      }
      await fetchAndLoadEvaluation(item);
      navigate('/evaluation');
    } catch (err) {
      setReportError(err.message || 'Failed to load evaluation report from backend.');
    }
  };

  const confirmDelete = async () => {
    if (!itemToDelete) return;
    setIsMutating(true);
    setReportError('');
    try {
      await deleteHistoryItem(itemToDelete.id);
      toast.success('Interview record deleted.');
      setItemToDelete(null);
    } catch (err) {
      setReportError(err.message || 'Failed to delete interview record.');
      setItemToDelete(null);
    } finally {
      setIsMutating(false);
    }
  };

  const handleClearAll = async () => {
    setIsMutating(true);
    setReportError('');
    try {
      await clearAllHistory();
      toast.success('All interview history cleared.');
      setShowClearAllModal(false);
    } catch (err) {
      setReportError(err.message || 'Failed to clear interview history.');
      setShowClearAllModal(false);
    } finally {
      setIsMutating(false);
    }
  };

  const renderScoreBadge = (item) => {
    if (item.status === 'IN_PROGRESS') {
      return (
        <Badge variant="amber" size="sm" dot>
          In Progress
        </Badge>
      );
    }
    const score = item.score ?? item.overallScore ?? 0;
    const variant = score >= 75 ? 'emerald' : score >= 50 ? 'brand' : 'amber';
    return (
      <Badge variant={variant} size="sm" className="tabular-nums">
        {score} / 100
      </Badge>
    );
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Interview History"
        description="Search, filter, and revisit detailed evaluation reports from your past interview rounds."
        actions={
          <>
            {historyMode === 'interview' && history.length > 0 && (
              <Button
                variant="secondary"
                size="sm"
                icon={Trash2}
                onClick={() => setShowClearAllModal(true)}
                className="text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40"
              >
                Clear All
              </Button>
            )}
            <Link to={historyMode === 'mcq' ? '/mcq-practice' : '/start-interview'}>
              <Button variant="primary" size="sm" icon={historyMode === 'mcq' ? ListChecks : Play}>
                {historyMode === 'mcq' ? 'New MCQ Quiz' : 'New Interview'}
              </Button>
            </Link>
          </>
        }
      />

      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => setHistoryMode('interview')}
          className={`px-4 py-2 rounded-full text-xs font-bold border transition-colors cursor-pointer ${
            historyMode === 'interview'
              ? 'bg-[#232F3E] text-[#FFD814] border-[#232F3E] dark:bg-[#FFD814] dark:text-[#0F1111]'
              : 'bg-white dark:bg-[#18202B] text-[#0F1111] dark:text-slate-200 border-[#D5D9D9] dark:border-slate-700'
          }`}
        >
          Interview Sessions
        </button>
        <button
          type="button"
          onClick={() => setHistoryMode('mcq')}
          className={`px-4 py-2 rounded-full text-xs font-bold border transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
            historyMode === 'mcq'
              ? 'bg-[#232F3E] text-[#FFD814] border-[#232F3E] dark:bg-[#FFD814] dark:text-[#0F1111]'
              : 'bg-white dark:bg-[#18202B] text-[#0F1111] dark:text-slate-200 border-[#D5D9D9] dark:border-slate-700'
          }`}
        >
          <ListChecks className="w-3.5 h-3.5" />
          <span>MCQ Quizzes</span>
        </button>
      </div>

      <Card bodyClassName="p-4">
        <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
          <FormInput
            type="text"
            icon={Search}
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search by technology, interview type, or topic..."
            aria-label="Search interview records"
            className="flex-1"
          />

          <div className="flex flex-wrap items-center gap-2.5">
            {historyMode === 'interview' && (
              <FormSelect
                value={techFilter}
                onChange={(e) => setTechFilter(e.target.value)}
                aria-label="Filter by technology"
                options={[
                  { value: 'all', label: 'All Technologies' },
                  { value: 'java', label: 'Java' },
                  { value: 'python', label: 'Python' },
                  { value: 'javascript', label: 'JavaScript' },
                  { value: 'react', label: 'React' },
                  { value: 'spring boot', label: 'Spring Boot' },
                  { value: 'sql', label: 'SQL' },
                ]}
              />
            )}

            <FormSelect
              value={difficultyFilter}
              onChange={(e) => setDifficultyFilter(e.target.value)}
              aria-label="Filter by difficulty"
              options={[
                { value: 'all', label: 'All Difficulties' },
                { value: 'beginner', label: 'Beginner' },
                { value: 'intermediate', label: 'Intermediate' },
                { value: 'advanced', label: 'Advanced' },
              ]}
            />

            <FormSelect
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              aria-label="Filter by status"
              options={[
                { value: 'all', label: 'All Statuses' },
                { value: 'completed', label: 'Completed' },
                { value: 'in_progress', label: 'In Progress' },
              ]}
            />

            {hasActiveFilters && (
              <Button variant="ghost" size="sm" onClick={resetFilters}>
                Reset
              </Button>
            )}
            </div>
          </div>
      </Card>

      {(reportError || historyError || (historyMode === 'mcq' && mcqError)) && (
        <AlertBanner variant="error" message={(historyMode === 'mcq' && mcqError) || reportError || historyError} />
      )}

      {historyMode === 'mcq' ? (
        isMcqLoading && mcqAttempts.length === 0 ? (
          <Card bodyClassName="p-10">
            <LoadingSpinner label="Loading MCQ quiz history..." />
          </Card>
        ) : filteredMcqAttempts.length === 0 ? (
          <EmptyState
            icon={ListChecks}
            title="No MCQ quiz history yet"
            description="Launch an AI-generated MCQ practice quiz to track objective scores and review explanations."
            action={
              <Link to="/mcq-practice">
                <Button variant="primary" size="sm" icon={ListChecks}>
                  Start MCQ Practice
                </Button>
              </Link>
            }
          />
        ) : (
          <Card bodyClassName="p-0">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-700 bg-[#F7F8FA] dark:bg-[#0F141B]/60 text-[11px] font-bold uppercase tracking-wider text-[#565959] dark:text-slate-400">
                    <th className="py-3.5 px-5">Subject &amp; Topic</th>
                    <th className="py-3.5 px-4">Difficulty</th>
                    <th className="py-3.5 px-4">Questions</th>
                    <th className="py-3.5 px-4">Accuracy</th>
                    <th className="py-3.5 px-5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-700/80 text-xs sm:text-sm">
                  {filteredMcqAttempts.map((item) => {
                    const completed = item.status === 'COMPLETED';
                    const acc = Math.round(item.accuracy ?? item.score ?? 0);
                    return (
                      <tr
                        key={item.attemptId}
                        className="hover:bg-[#F7FAFA] dark:hover:bg-[#232F3E]/60 transition-colors"
                      >
                        <td className="py-3.5 px-5">
                          <div className="font-semibold text-[#0F1111] dark:text-white">
                            {item.subject}
                          </div>
                          <div className="text-xs text-[#565959] dark:text-slate-400">
                            {item.topic || 'Balanced Mix'}
                          </div>
                        </td>
                        <td className="py-3.5 px-4 text-[#565959] dark:text-slate-300 text-xs">
                          {item.difficulty}
                        </td>
                        <td className="py-3.5 px-4 text-[#565959] dark:text-slate-300 text-xs tabular-nums">
                          {completed
                            ? `${item.correctCount ?? 0}/${item.totalQuestions} correct`
                            : `${item.totalQuestions} Qs`}
                        </td>
                        <td className="py-3.5 px-4">
                          {completed ? (
                            <Badge
                              variant={acc >= 75 ? 'emerald' : acc >= 50 ? 'brand' : 'amber'}
                              size="sm"
                            >
                              {acc}%
                            </Badge>
                          ) : (
                            <Badge variant="amber" size="sm" dot>
                              In Progress
                            </Badge>
                          )}
                        </td>
                        <td className="py-3.5 px-5 text-right">
                          <div className="inline-flex items-center justify-end gap-2">
                            <Button
                              variant="primary"
                              size="sm"
                              iconRight={ExternalLink}
                              onClick={() =>
                                navigate(
                                  completed
                                    ? `/mcq-result/${item.attemptId}`
                                    : `/mcq-session/${item.attemptId}`
                                )
                              }
                            >
                              {completed ? 'View Result' : 'Resume'}
                            </Button>
                            <button
                              type="button"
                              onClick={() => setMcqToDelete(item)}
                              aria-label={`Delete ${item.subject} quiz`}
                              className="p-2 rounded-full text-slate-400 hover:text-[#CC0C39] dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 border border-[#D5D9D9] dark:border-slate-700 transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Card>
        )
      ) : isHistoryLoading && history.length === 0 ? (
        <Card bodyClassName="p-10">
          <LoadingSpinner label="Loading interview history..." />
        </Card>
      ) : filteredHistory.length === 0 ? (
        <EmptyState
          icon={FileText}
          title="No interview records found"
          description={
            hasActiveFilters
              ? 'No sessions match your current search or filter criteria.'
              : 'You have not started or completed any interviews yet.'
          }
          action={
            hasActiveFilters ? (
              <Button variant="secondary" size="sm" icon={RotateCcw} onClick={resetFilters}>
                Clear Filters
              </Button>
            ) : (
              <Link to="/start-interview">
                <Button variant="primary" size="sm" icon={Play}>
                  Start Your First Interview
                </Button>
              </Link>
            )
          }
        />
      ) : (
        <Card bodyClassName="p-0">
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-700 bg-[#F7F8FA] dark:bg-[#0F141B]/60 text-[11px] font-bold uppercase tracking-wider text-[#565959] dark:text-slate-400">
                  <th className="py-3.5 px-5">Technology</th>
                  <th className="py-3.5 px-4">Interview Type</th>
                  <th className="py-3.5 px-4">Difficulty</th>
                  <th className="py-3.5 px-4">Questions</th>
                  <th className="py-3.5 px-4">Date</th>
                  <th className="py-3.5 px-4">Score / Status</th>
                  <th className="py-3.5 px-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-700/80 text-xs sm:text-sm">
                {filteredHistory.map((item) => (
                  <tr
                    key={item.id}
                    className="hover:bg-[#F7FAFA] dark:hover:bg-[#232F3E]/50 transition-colors"
                  >
                    <td className="py-3.5 px-5 font-semibold text-[#0F1111] dark:text-white whitespace-nowrap">
                      {item.technology || 'Technical'}
                    </td>
                    <td className="py-3.5 px-4 text-[#565959] dark:text-slate-300 text-xs whitespace-nowrap">
                      {item.interviewType || 'Technical'}
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <Badge variant="slate" size="sm">
                        {item.difficulty || 'Intermediate'}
                      </Badge>
                    </td>
                    <td className="py-3.5 px-4 text-[#565959] dark:text-slate-300 text-xs tabular-nums whitespace-nowrap">
                      {item.questionCount || 5}
                    </td>
                    <td className="py-3.5 px-4 text-[#565959] dark:text-slate-400 text-xs tabular-nums whitespace-nowrap">
                      {item.date}
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">{renderScoreBadge(item)}</td>
                    <td className="py-3.5 px-5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-2">
                        <Button
                          variant="secondary"
                          size="sm"
                          iconRight={ExternalLink}
                          onClick={() => handleViewResults(item)}
                        >
                          {item.status === 'IN_PROGRESS' ? 'Resume' : 'View Details'}
                        </Button>
                        <button
                          type="button"
                          onClick={() => setItemToDelete(item)}
                          aria-label={`Delete ${item.technology} interview from ${item.date}`}
                          className="p-2 rounded-full text-slate-400 hover:text-[#CC0C39] dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 border border-[#D5D9D9] dark:border-slate-700 transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                        </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            </div>

          <div className="md:hidden divide-y divide-slate-200 dark:divide-slate-700">
            {filteredHistory.map((item) => (
              <div key={item.id} className="p-4 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-sm font-semibold text-[#0F1111] dark:text-white">
                      {item.technology} • {item.interviewType}
                      </div>
                    <div className="text-xs text-[#565959] dark:text-slate-400 mt-0.5 tabular-nums">
                      {item.difficulty} • {item.questionCount || 5} questions • {item.date}
                      </div>
                    </div>
                  {renderScoreBadge(item)}
                  </div>

                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setItemToDelete(item)}
                    className="p-2 rounded-full text-slate-500 hover:text-[#CC0C39] border border-[#D5D9D9] dark:border-slate-700 cursor-pointer"
                    aria-label="Delete interview"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                  <Button
                    variant="primary"
                    size="sm"
                    iconRight={ExternalLink}
                    onClick={() => handleViewResults(item)}
                  >
                    {item.status === 'IN_PROGRESS' ? 'Resume Session' : 'View Details'}
                  </Button>
                  </div>
                </div>
            ))}
            </div>
        </Card>
      )}

      <ConfirmDialog
        isOpen={Boolean(itemToDelete)}
        onClose={() => setItemToDelete(null)}
        onConfirm={confirmDelete}
        title="Delete Interview Record"
        message={
          <>
            Are you sure you want to delete the{' '}
            <strong className="text-[#0F1111] dark:text-white">{itemToDelete?.technology}</strong> session from{' '}
            <strong className="text-[#0F1111] dark:text-white">{itemToDelete?.date}</strong>?
          </>
        }
        detail="This permanently deletes the session and evaluation from your account."
        confirmLabel="Delete Record"
        loading={isMutating}
      />

      <ConfirmDialog
        isOpen={showClearAllModal}
        onClose={() => setShowClearAllModal(false)}
        onConfirm={handleClearAll}
        title="Clear All Interview History"
        message={`This will permanently delete all ${history.length} interview record${
          history.length === 1 ? '' : 's'
        } from your account and database.`}
        confirmLabel="Delete All Records"
        loading={isMutating}
      />

      <ConfirmDialog
        isOpen={Boolean(mcqToDelete)}
        onClose={() => setMcqToDelete(null)}
        onConfirm={confirmDeleteMcq}
        title="Delete MCQ Quiz Attempt"
        message={
          <>
            Are you sure you want to delete this{' '}
            <strong className="text-[#0F1111] dark:text-white">{mcqToDelete?.subject}</strong> quiz attempt?
          </>
        }
        detail="This permanently deletes the quiz attempt and answers from your account."
        confirmLabel="Delete Quiz"
        loading={isMutating}
      />
    </div>
  );
}
