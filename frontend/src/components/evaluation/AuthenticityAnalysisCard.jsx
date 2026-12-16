import React, { useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Info,
  RefreshCw,
  SearchCheck,
  ShieldCheck,
} from 'lucide-react';
import Badge from '../common/Badge';
import Button from '../common/Button';
import AlertBanner from '../common/AlertBanner';

function isSafeHttpUrl(url) {
  if (!url || typeof url !== 'string') return false;
  try {
    const parsed = new URL(url.trim());
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function highlightPassages(fullText, matchedPassages = []) {
  if (!fullText || !Array.isArray(matchedPassages) || matchedPassages.length === 0) {
    return [{ text: fullText, matchType: null }];
  }

  let segments = [{ text: fullText, matchType: null }];
  matchedPassages.forEach((m) => {
    const snippet = m?.passage;
    if (!snippet) return;
    const nextSegments = [];
    segments.forEach((seg) => {
      if (seg.matchType) {
        nextSegments.push(seg);
        return;
      }
      const idx = seg.text.toLowerCase().indexOf(snippet.toLowerCase());
      if (idx === -1) {
        nextSegments.push(seg);
        return;
      }
      if (idx > 0) {
        nextSegments.push({ text: seg.text.slice(0, idx), matchType: null });
      }
      nextSegments.push({
        text: seg.text.slice(idx, idx + snippet.length),
        matchType: m.matchType,
        sourceUrl: m.sourceUrl,
      });
      if (idx + snippet.length < seg.text.length) {
        nextSegments.push({ text: seg.text.slice(idx + snippet.length), matchType: null });
      }
    });
    segments = nextSegments;
  });

  return segments;
}

export default function AuthenticityAnalysisCard({
  candidateAnswer,
  analysisData,
  analysisError,
  isAnalyzing,
  onRunAnalysis,
}) {
  const [isExpanded, setIsExpanded] = useState(Boolean(analysisData));

  const ai = analysisData?.aiContent || null;
  const plag = analysisData?.plagiarism || null;
  const orig = analysisData?.originality || null;
  const patterns = analysisData?.writingPatterns || null;

  const patternScore = ai?.estimatedAiPatternScore ?? ai?.estimatedAiLikelihood ?? null;
  const isInsufficientEvidence = Boolean(ai?.insufficientEvidence) || patternScore === null;

  const hasValidAnswer =
    Boolean(candidateAnswer) &&
    candidateAnswer.trim().length > 0 &&
    candidateAnswer.trim() !== '[No response provided]';

  const highlightedSegments = useMemo(
    () => highlightPassages(candidateAnswer || '', plag?.matchedPassages || []),
    [candidateAnswer, plag?.matchedPassages]
  );

  const safeSources = useMemo(
    () => (Array.isArray(plag?.sources) ? plag.sources.filter((s) => isSafeHttpUrl(s?.url)) : []),
    [plag?.sources]
  );

  return (
    <div className="rounded-lg border border-slate-300 dark:border-slate-700 overflow-hidden bg-white dark:bg-[#0F141B]/70">
      {/* Dark Navy Header Strip with Yellow Accent */}
      <button
        type="button"
        onClick={() => setIsExpanded((prev) => !prev)}
        aria-expanded={isExpanded}
        className="w-full px-4 py-3 bg-[#131921] text-white flex flex-wrap items-center justify-between gap-3 text-left hover:bg-[#1c2430] transition-colors cursor-pointer"
      >
        <div className="flex items-center gap-2.5">
          <span className="w-7 h-7 rounded-md bg-[#232F3E] border border-[#FFD814]/40 flex items-center justify-center shrink-0">
            <ShieldCheck className="w-4 h-4 text-[#FFD814]" />
          </span>
          <div>
            <span className="text-xs sm:text-sm font-bold text-white block">
              AI &amp; Originality Analysis
            </span>
            <span className="text-[11px] text-slate-300 block">
              Section 2: Answer Authenticity Analysis (informational only — never reduces technical score)
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {isAnalyzing && (
            <Badge variant="amber" size="sm">
              Analyzing...
            </Badge>
          )}
          {ai && (
            <Badge variant={isInsufficientEvidence ? 'slate' : 'brand'} size="sm">
              {isInsufficientEvidence
                ? 'Pattern Score: Insufficient Evidence'
                : `AI-Writing Pattern: ${patternScore}% • ${ai.confidenceLevel}`}
            </Badge>
          )}
          {plag && (
            <Badge variant={plag.available ? 'teal' : 'slate'} size="sm">
              {plag.available
                ? `Similarity: ${plag.similarityPercentage ?? 0}%`
                : 'Plagiarism Check Unavailable'}
            </Badge>
          )}
          {isExpanded ? (
            <ChevronUp className="w-4 h-4 text-[#FFD814]" />
          ) : (
            <ChevronDown className="w-4 h-4 text-[#FFD814]" />
          )}
        </div>
      </button>

      {isExpanded && (
        <div className="p-4 space-y-4 text-xs">
          {isAnalyzing && (
            <div className="p-3 rounded-lg bg-[#131921] text-white border border-slate-700 flex items-center gap-2.5">
              <span className="w-3.5 h-3.5 border-2 border-[#FFD814] border-t-transparent rounded-full animate-spin shrink-0" />
              <span className="text-xs text-[#FFD814] font-semibold">
                Running AI-writing pattern and online similarity verification...
              </span>
            </div>
          )}

          {analysisError && (
            <AlertBanner variant="warning" title="Analysis Notice:" message={analysisError} />
          )}

          {!analysisData ? (
            <div className="p-3.5 rounded-lg border border-dashed border-slate-300 dark:border-slate-700 bg-[#F7F8FA] dark:bg-[#18202B] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-0.5">
                <p className="font-semibold text-[#0F1111] dark:text-white">
                  {hasValidAnswer
                    ? 'Authenticity analysis is unavailable for this response yet.'
                    : 'No written answer was submitted for this question.'}
                </p>
                <p className="text-[#565959] dark:text-slate-400">
                  {hasValidAnswer
                    ? 'Run writing-pattern and online similarity verification without affecting your interview score.'
                    : 'Only non-empty submitted answers can be analyzed.'}
                </p>
              </div>
              {hasValidAnswer && (
                <Button
                  variant="primary"
                  size="sm"
                  icon={RefreshCw}
                  loading={isAnalyzing}
                  disabled={isAnalyzing}
                  onClick={onRunAnalysis}
                  className="no-print"
                >
                  {isAnalyzing ? 'Analyzing...' : 'Run AI & Originality Check'}
                </Button>
              )}
            </div>
          ) : (
            <>
              {/* A. AI-Writing Pattern Analysis */}
              {ai && (
                <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-[#F7F8FA] dark:bg-[#18202B] space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold text-[#0F1111] dark:text-white text-xs sm:text-sm">
                      A. AI-Writing Pattern Analysis
                    </span>
                    <Badge
                      variant={
                        ai.confidenceLevel === 'Moderate'
                          ? 'brand'
                          : 'slate'
                      }
                      size="sm"
                    >
                      Confidence: {ai.confidenceLevel}
                    </Badge>
                  </div>

                  {isInsufficientEvidence ? (
                    <AlertBanner
                      variant="info"
                      title="Insufficient Evidence:"
                      message={ai.interpretation}
                    />
                  ) : (
                    <>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="p-3 rounded-md bg-[#131921] text-white border border-slate-700 space-y-1.5">
                          <div className="flex items-center justify-between">
                            <span className="text-slate-300 font-semibold">
                              Estimated AI-Writing Pattern Score
                            </span>
                            <span className="font-extrabold text-[#FFD814] tabular-nums">
                              {patternScore}%
                            </span>
                          </div>
                          <div className="w-full h-2 rounded-full bg-slate-800 overflow-hidden">
                            <div
                              className="h-full bg-[#FFD814] rounded-full"
                              style={{ width: `${patternScore}%` }}
                            />
                          </div>
                        </div>

                        <div className="p-3 rounded-md bg-white dark:bg-[#0F141B] border border-slate-200 dark:border-slate-700 space-y-1.5">
                          <div className="flex items-center justify-between">
                            <span className="text-[#565959] dark:text-slate-300 font-semibold">
                              Human-like Cadence Estimate
                            </span>
                            <span className="font-extrabold text-[#067D62] dark:text-emerald-400 tabular-nums">
                              {ai.estimatedHumanWriting ?? Math.max(0, 100 - patternScore)}%
                            </span>
                          </div>
                          <div className="w-full h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                            <div
                              className="h-full bg-[#067D62] rounded-full"
                              style={{
                                width: `${ai.estimatedHumanWriting ?? Math.max(0, 100 - patternScore)}%`,
                              }}
                            />
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-1.5">
                        <Badge variant={ai.repetitiveStructuresDetected ? 'amber' : 'emerald'} size="sm">
                          Repetitive Structures: {ai.repetitiveStructuresDetected ? 'Detected' : 'Low'}
                        </Badge>
                        <Badge variant={ai.genericFormalExpressionsDetected ? 'amber' : 'emerald'} size="sm">
                          Generic Expressions: {ai.genericFormalExpressionsDetected ? 'Detected' : 'Low'}
                        </Badge>
                        <Badge variant={ai.uniformSentenceStructureDetected ? 'amber' : 'emerald'} size="sm">
                          Sentence Uniformity: {ai.uniformSentenceStructureDetected ? 'High Uniformity' : 'Varied'}
                        </Badge>
                      </div>

                      <p className="text-[#0F1111] dark:text-slate-200 leading-relaxed">
                        <strong>Interpretation:</strong> {ai.interpretation}
                      </p>
                    </>
                  )}

                  {ai.methodologyNote && (
                    <p className="text-[11px] text-[#565959] dark:text-slate-400">
                      <strong>Methodology:</strong> {ai.methodologyNote}
                    </p>
                  )}

                  {ai.disclaimer && (
                    <p className="text-[11px] text-[#565959] dark:text-slate-400 italic flex items-start gap-1.5">
                      <Info className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[#007185] dark:text-[#FFD814]" />
                      <span>{ai.disclaimer}</span>
                    </p>
                  )}
                </div>
              )}

              {/* B. Online Plagiarism / Text Similarity Detection */}
              {plag && (
                <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#18202B] space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold text-[#0F1111] dark:text-white text-xs sm:text-sm flex items-center gap-1.5">
                      <SearchCheck className="w-4 h-4 text-[#007185] dark:text-sky-400" />
                      <span>B. Online Plagiarism &amp; Similarity Detection</span>
                    </span>
                    <div className="flex items-center gap-1.5">
                      {plag.available && (
                        <Badge variant="slate" size="sm">
                          Search Snippets Checked
                        </Badge>
                      )}
                      <Badge variant={plag.available ? 'teal' : 'slate'} size="sm">
                        {plag.available
                          ? `Similarity: ${plag.similarityPercentage ?? 0}%`
                          : 'Unavailable'}
                      </Badge>
                    </div>
                  </div>

                  {!plag.available ? (
                    <AlertBanner
                      variant="warning"
                      message={plag.statusMessage || 'Online plagiarism verification unavailable.'}
                    />
                  ) : (
                    <>
                      <div className="flex flex-wrap gap-2 text-[11px]">
                        <Badge variant="rose" size="sm">
                          Exact Matches: {plag.exactMatchCount ?? 0}
                        </Badge>
                        <Badge variant="amber" size="sm">
                          Approximate Similarity: {plag.approximateMatchCount ?? 0}
                        </Badge>
                        <Badge variant="emerald" size="sm">
                          Unmatched Passages: {(plag.unmatchedPassages || []).length}
                        </Badge>
                      </div>

                      <p className="text-[#565959] dark:text-slate-300">{plag.statusMessage}</p>

                      {plag.similarityCalculationExplanation && (
                        <p className="text-[11px] text-[#565959] dark:text-slate-400">
                          <strong>Score Calculation:</strong> {plag.similarityCalculationExplanation}
                        </p>
                      )}

                      {plag.snippetVerificationNote && (
                        <p className="text-[11px] text-[#565959] dark:text-slate-400 italic">
                          {plag.snippetVerificationNote}
                        </p>
                      )}

                      {Array.isArray(plag.matchedPassages) && plag.matchedPassages.length > 0 && (
                        <div className="p-3 rounded-md border border-slate-200 dark:border-slate-700 bg-[#F7F8FA] dark:bg-[#0F141B] leading-relaxed whitespace-pre-wrap">
                          {highlightedSegments.map((seg, i) =>
                            seg.matchType ? (
                              <mark
                                key={i}
                                className={`px-1 rounded ${
                                  seg.matchType === 'EXACT'
                                    ? 'bg-rose-200 text-rose-950 dark:bg-rose-900/70 dark:text-rose-100'
                                    : 'bg-amber-200 text-amber-950 dark:bg-amber-900/70 dark:text-amber-100'
                                }`}
                              >
                                {seg.text}
                              </mark>
                            ) : (
                              <React.Fragment key={i}>{seg.text}</React.Fragment>
                            )
                          )}
                        </div>
                      )}

                      {safeSources.length > 0 && (
                        <div className="space-y-1.5">
                          <span className="font-semibold text-[#0F1111] dark:text-white block">
                            Verified Accessible Source Links (Search Snippets):
                          </span>
                          {safeSources.map((src, sIdx) => (
                            <div
                              key={sIdx}
                              className="flex flex-wrap items-center justify-between gap-2 p-2 rounded border border-slate-200 dark:border-slate-700"
                            >
                              <a
                                href={src.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-[#007185] dark:text-sky-400 hover:underline inline-flex items-center gap-1 break-all"
                              >
                                <span>{src.title || src.url}</span>
                                <ExternalLink className="w-3 h-3 shrink-0" />
                              </a>
                              <Badge variant={src.matchType === 'EXACT' ? 'rose' : 'amber'} size="sm">
                                {src.matchType} • {src.similarityScore}%
                              </Badge>
                            </div>
                          ))}
                        </div>
                      )}
                    </>
                  )}
                </div>
              )}

              {/* C. Originality & D. Writing Pattern Analysis */}
              {(orig || patterns) && (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                  {orig && (
                    <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-[#F7F8FA] dark:bg-[#18202B] space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-[#0F1111] dark:text-white">
                          C. Originality Assessment
                        </span>
                        {orig.verifiedOnlineCheck && orig.estimatedOriginalityPercentage !== null && (
                          <Badge variant="emerald" size="sm">
                            Est. Originality: {orig.estimatedOriginalityPercentage}%
                          </Badge>
                        )}
                      </div>
                      <p className="text-[#565959] dark:text-slate-300 leading-relaxed">
                        {orig.assessmentSummary}
                      </p>
                      {Array.isArray(orig.potentiallyOriginalPassages) &&
                        orig.potentiallyOriginalPassages.length > 0 && (
                          <div>
                            <span className="font-semibold text-[#067D62] dark:text-emerald-300 block mb-0.5">
                              Unmatched / Potentially Original Passages:
                            </span>
                            <ul className="list-disc pl-4 space-y-0.5 text-[#565959] dark:text-slate-300">
                              {orig.potentiallyOriginalPassages.slice(0, 3).map((p, i) => (
                                <li key={i} className="line-clamp-2">
                                  {p}
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}
                      <p className="text-[11px] text-[#565959] dark:text-slate-400 italic">
                        {orig.limitations}
                      </p>
                    </div>
                  )}

                  {patterns && (
                    <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-[#F7F8FA] dark:bg-[#18202B] space-y-2">
                      <span className="font-bold text-[#0F1111] dark:text-white block">
                        D. Writing Pattern Analysis
                      </span>
                      <ul className="space-y-1 text-[#565959] dark:text-slate-300 leading-relaxed">
                        <li>
                          <strong className="text-[#0F1111] dark:text-white">Sentence Structure:</strong>{' '}
                          {patterns.sentenceStructure}
                        </li>
                        <li>
                          <strong className="text-[#0F1111] dark:text-white">Vocabulary Variation:</strong>{' '}
                          {patterns.vocabularyPatterns}
                        </li>
                        <li>
                          <strong className="text-[#0F1111] dark:text-white">Repetition &amp; Repeated Phrases:</strong>{' '}
                          {patterns.repetition}
                        </li>
                        <li>
                          <strong className="text-[#0F1111] dark:text-white">Generic Expressions:</strong>{' '}
                          {patterns.genericExplanations}
                        </li>
                        {patterns.writingConsistency && (
                          <li>
                            <strong className="text-[#0F1111] dark:text-white">Writing Consistency:</strong>{' '}
                            {patterns.writingConsistency}
                          </li>
                        )}
                        <li>
                          <strong className="text-[#0F1111] dark:text-white">Natural Variation:</strong>{' '}
                          {patterns.naturalLanguageVariation}
                        </li>
                        <li>
                          <strong className="text-[#0F1111] dark:text-white">Personal Reasoning:</strong>{' '}
                          {patterns.personalExamplesAndReasoning}
                        </li>
                      </ul>

                      {Array.isArray(patterns.patterns) && patterns.patterns.length > 0 && (
                        <div className="pt-1 space-y-1">
                          {patterns.patterns.map((pat, pIdx) => (
                            <div
                              key={pIdx}
                              className="p-2 rounded bg-white dark:bg-[#0F141B] border border-slate-200 dark:border-slate-700"
                            >
                              <div className="font-semibold text-[#0F1111] dark:text-[#FFD814]">
                                {pat.title} ({pat.severity})
                              </div>
                              <div className="text-[11px] text-[#565959] dark:text-slate-300">
                                {pat.explanation || pat.description}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              {hasValidAnswer && (
                <div className="flex justify-end no-print">
                  <Button
                    variant="secondary"
                    size="sm"
                    icon={RefreshCw}
                    loading={isAnalyzing}
                    disabled={isAnalyzing}
                    onClick={onRunAnalysis}
                  >
                    Re-run Authenticity Analysis
                  </Button>
                </div>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
