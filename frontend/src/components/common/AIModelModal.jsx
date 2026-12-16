import React, { useState, useEffect } from 'react';
import {
  Cpu,
  CheckCircle2,
  AlertCircle,
  ShieldCheck,
  RefreshCw,
} from 'lucide-react';
import Modal from './Modal';
import Button from './Button';
import { checkAiServiceStatus } from '../../services/aiService';

export default function AIModelModal({ isOpen, onClose, onConfigSaved }) {
  const [isTesting, setIsTesting] = useState(false);
  const [statusResult, setStatusResult] = useState(null);

  useEffect(() => {
    if (isOpen) {
      handleCheckStatus();
    }
  }, [isOpen]);

  const handleCheckStatus = async () => {
    setIsTesting(true);
    const result = await checkAiServiceStatus();
    setIsTesting(false);
    setStatusResult(result);
    if (onConfigSaved) onConfigSaved();
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="AI Evaluation Service Status"
      description="Live health and upstream connectivity reported by Spring Boot and FastAPI."
    >
      <div className="space-y-4">
        <div className="rounded-lg border border-[#D5D9D9] dark:border-slate-700 bg-[#F7F8FA] dark:bg-[#0F141B] p-4 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#0F1111] dark:text-white">
              Connection Status
            </span>
            {isTesting ? (
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#565959] dark:text-slate-300">
                <RefreshCw className="w-3.5 h-3.5 animate-spin text-[#FF9900]" />
                Checking...
              </span>
            ) : statusResult?.state === 'READY' ? (
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#067D62] dark:text-emerald-400">
                <CheckCircle2 className="w-4 h-4" />
                Ready (Verified)
              </span>
            ) : statusResult?.state === 'DEGRADED' ? (
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#B45309] dark:text-[#FEBD69]">
                <AlertCircle className="w-4 h-4" />
                Degraded
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#CC0C39] dark:text-rose-400">
                <AlertCircle className="w-4 h-4" />
                Unavailable
              </span>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3 pt-2.5 border-t border-slate-200 dark:border-slate-700 text-xs">
            <div>
              <span className="text-[#565959] dark:text-slate-400 block">Provider</span>
              <span className="font-semibold text-[#0F1111] dark:text-white capitalize">
                {statusResult?.provider || 'Groq'}
              </span>
            </div>
            <div>
              <span className="text-[#565959] dark:text-slate-400 block">Active Model</span>
              <span className="font-mono text-[11px] font-semibold text-[#0F1111] dark:text-[#FEBD69] break-all">
                {statusResult?.model || 'Not reported'}
              </span>
            </div>
          </div>

          {statusResult && !statusResult.success && (
            <div className="p-2.5 rounded-md bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-900/60 text-xs text-rose-800 dark:text-rose-200">
              {statusResult.error || 'AI service is currently unreachable.'}
            </div>
          )}
        </div>

        <div className="rounded-lg border border-[#D5D9D9] dark:border-slate-700 bg-white dark:bg-[#0F141B] p-3.5 flex items-start gap-2.5 text-xs text-[#565959] dark:text-slate-300">
          <ShieldCheck className="w-4 h-4 text-[#067D62] dark:text-emerald-400 shrink-0 mt-0.5" />
          <p className="leading-relaxed">
            API credentials and model routing are managed exclusively on the server inside{' '}
            <code className="px-1.5 py-0.5 rounded bg-[#F0F2F2] dark:bg-[#232F3E] text-[#0F1111] dark:text-[#FEBD69] font-mono text-[11px]">
              ai-service/.env
            </code>
            . No LLM keys are exposed to the browser.
          </p>
        </div>

        <div className="pt-2 flex items-center justify-between gap-3 border-t border-slate-200 dark:border-slate-700">
          <Button
            variant="secondary"
            size="sm"
            icon={isTesting ? RefreshCw : Cpu}
            disabled={isTesting}
            onClick={handleCheckStatus}
          >
            {isTesting ? 'Checking Connection...' : 'Re-check Connection'}
          </Button>
          <Button variant="primary" size="sm" onClick={onClose}>
            Close
          </Button>
        </div>
      </div>
    </Modal>
  );
}
