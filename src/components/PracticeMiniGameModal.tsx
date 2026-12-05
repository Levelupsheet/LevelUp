"use client";

import { useDialogFocus } from "@/lib/useDialogFocus";
import React, { useEffect, useState } from "react";
import GameEngine from "@/components/GameEngine";
import type { DiabloQuestion, DiabloQuizRunSummary } from "@/components/DiabloQuizRunner";
import { applyBossAbilitiesToQuestions, bossCombatRules, bossVisualMeta, buildBossProfile, mapBossQuestion, selectBossQuestions } from "@/lib/bossBattle";
import { useContentPools } from "@/lib/useContentPools";
import { testNowBanks } from "@/lib/contentPools";
import { getActiveUser } from "@/lib/userStore";

type Kind = "position" | "cert" | "test";
type PositionPath = "HELPDESK_SUPPORT" | "DESKTOP_TECHNICIAN" | "CLOUD_ENGINEER";
type CertTrack = "A_PLUS" | "SECURITY_PLUS" | "AZ_900" | "AWS" | "AZURE" | "MD_102";

export default function PracticeMiniGameModal(props: {
  open: boolean;
  kind: Kind;
  defaultPath?: PositionPath;
  playerPosition?: PositionPath;
  onClose: () => void;
  onXpChange?: (xp: number, level: number) => void;
}) {
  const { open, kind, defaultPath, playerPosition, onClose, onXpChange } = props;
  const [step, setStep] = useState<"setup" | "quiz" | "summary" | "boss">("setup");
  const [path, setPath] = useState<PositionPath>(defaultPath ?? "HELPDESK_SUPPORT");
  const [cert, setCert] = useState<CertTrack>("A_PLUS");
  const [testMode, setTestMode] = useState<"STANDARD" | "WEAK_DOMAIN" | "MISSED_QUESTIONS">("STANDARD");
  const [testBank, setTestBank] = useState<string>("MIXED");
  const { pools, loading: poolsLoading, error: poolsError } = useContentPools(open);
  const [trainingPoolKey, setTrainingPoolKey] = useState("");
  const trainingPools = pools.filter(p => p.lane === "TRAINING");
  const certPools = pools.filter(p => p.lane === "CERTIFICATIONS");
  const selectedTrainingPool = trainingPools.find(p => p.key === trainingPoolKey) || trainingPools.find(p => p.startingPosition === path) || trainingPools[0];
  const selectedCertPool = certPools.find(p => p.certExam === cert) || certPools[0];
  const testBanks = testNowBanks(pools).filter(b => b.questionCount > 0);
  const selectedTestBank = testBanks.find(b => b.domain === testBank) || testBanks[0];
  const selectionReady = !poolsLoading && !poolsError && Boolean(kind === "position" ? selectedTrainingPool : kind === "cert" ? selectedCertPool : selectedTestBank);
  const [finalScore, setFinalScore] = useState<{ correct: number; total: number; xp: number; timeLeft?: number; bestStreak?: number; outcome?: "victory" | "defeat" | "complete" | null; playerHP?: number }>({ correct: 0, total: 0, xp: 0, outcome: null });
  const [learningPath, setLearningPath] = useState<any | null>(null);
  const [sessionMastery, setSessionMastery] = useState<Record<string, number>>({});
  const [previousLearningPath, setPreviousLearningPath] = useState<any | null>(null);
  const [bossReady, setBossReady] = useState(false);
  const [bossLoading, setBossLoading] = useState(false);
  const [bossConsumed, setBossConsumed] = useState(false);
  const [bossQuestions, setBossQuestions] = useState<DiabloQuestion[]>([]);
  const [bossRules, setBossRules] = useState<any>(null);
  const [bossMeta, setBossMeta] = useState<{ bossName: string; bossLabel: string; introTitle: string; variant: string } | null>(null);
  const [bossReward, setBossReward] = useState<{ xp: number; won: boolean } | null>(null);
  const [runNonce, setRunNonce] = useState(0);

  async function abandonActiveRun() {
    // Explicit EXIT means "end this run", not "resume it next time".
    // Long-term mastery/history remain persisted independently.
    try {
      const response = await fetch(`/api/learning/session?lane=${encodeURIComponent(lane)}`, { cache: "no-store" as any });
      const json = await response.json().catch(() => null);
      const activeSessionId = String(json?.session?.id || "");
      if (activeSessionId) {
        await fetch("/api/learning/session", {
          method: "PATCH",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ sessionId: activeSessionId, status: "ABANDONED" }),
        });
      }
    } catch {}
  }

  async function exitRun() {
    if (step === "quiz" || step === "boss") await abandonActiveRun();
    setRunNonce((value) => value + 1);
    onClose();
  }

  const dialogRef = useDialogFocus(open, () => { void exitRun(); });

  useEffect(() => {
    if (!open) return;
    // Always start Position Training on the player's currently selected dashboard path.
    // This prevents a path chosen in an earlier modal session from leaking into a later run.
    if (kind === "position") setPath(defaultPath ?? "HELPDESK_SUPPORT");
    setStep("setup");
    setFinalScore({ correct: 0, total: 0, xp: 0 });
    setLearningPath(null);
    setSessionMastery({});
    setPreviousLearningPath(null);
    setBossReady(false);
    setBossLoading(false);
    setBossConsumed(false);
    setBossQuestions([]);
    setBossRules(null);
    setBossMeta(null);
    setBossReward(null);
  }, [open]);


  if (!open) return null;

  const title = kind === "position" ? "Position training" : kind === "cert" ? "Certification practice" : "Test now!";
  const subtitle = "";

  const lane = kind === "position" ? "TRAINING" : kind === "cert" ? "CERTIFICATIONS" : "TEST_NOW";

  function bossProgressKey() {
    return `lu_boss_progress_${lane}_${path}_${cert}`;
  }

  function shouldOfferBoss(summary: DiabloQuizRunSummary & { awardedXp?: number }) {
    const accuracy = summary.totalQuestions > 0 ? summary.correctCount / summary.totalQuestions : 0;
    if (accuracy < 0.7) return false;
    let chance = 0.2;
    if (accuracy >= 0.8) chance = 0.35;
    if (accuracy >= 0.9) chance = 0.5;
    if (accuracy >= 1) chance = 0.75;
    try {
      const raw = localStorage.getItem(bossProgressKey());
      const parsed = raw ? JSON.parse(raw) : { misses: 0 };
      const misses = Number(parsed?.misses || 0);
      if (misses >= 2) {
        localStorage.setItem(bossProgressKey(), JSON.stringify({ misses: 0 }));
        return true;
      }
      const hit = Math.random() < chance;
      localStorage.setItem(bossProgressKey(), JSON.stringify({ misses: hit ? 0 : misses + 1 }));
      return hit;
    } catch {
      return Math.random() < chance;
    }
  }

  async function buildBossRun(summary: DiabloQuizRunSummary & { awardedXp?: number }) {
    setBossLoading(true);
    try {
      const search = new URLSearchParams();
      search.set("lane", lane);
      // Inspect the complete active bank, not an adaptive subset that can omit curated hard content.
      search.set("questionCount", "0");
      search.set("shuffle", "1");
      if (kind === "position" && selectedTrainingPool) {
        search.set("careerPath", selectedTrainingPool.careerPath!);
        search.set("industry", selectedTrainingPool.industry!);
      }
      if (kind === "cert") search.set("certExam", selectedCertPool?.certExam || cert);
      if (kind === "test" && selectedTestBank?.domain !== "MIXED") search.set("bankDomain", selectedTestBank?.domain || "");
      const res = await fetch(`/api/content/active?${search.toString()}`, { cache: "no-store" as any });
      const json = await res.json().catch(() => null);
      const sourceQuestions = Array.isArray(json?.questions) ? json.questions : [];
      if (!sourceQuestions.length) throw new Error("This boss challenge is not available yet");
      const activeUser = getActiveUser();
      const weakestDomain = learningPath?.weakAreas?.[0]?.domain || learningPath?.predictedWeaknesses?.[0]?.domain || learningPath?.focusDomain || "general";
      const isGolden = summary.correctCount === summary.totalQuestions && Math.random() < 0.12;
      const profile = buildBossProfile({
        weakestDomain,
        userXp: Number((activeUser as any)?.xp || 0),
        sessionCorrectCount: summary.correctCount,
        sessionTotalQuestions: summary.totalQuestions,
        selectedQuestions: sourceQuestions,
        isGolden,
      });
      const picked = selectBossQuestions(sourceQuestions, 3, weakestDomain).map((q: any) => mapBossQuestion(q, weakestDomain));
      if (picked.length !== 3) throw new Error("This boss challenge is not available yet");
      const applied = applyBossAbilitiesToQuestions(picked, profile);
      const visual = bossVisualMeta(isGolden);
      setBossQuestions(applied.map((q: any) => ({
        id: q.id,
        prompt: q.prompt,
        type: q.type as any,
        choices: q.choices,
        correctIndex: q.correctIndex,
        data: q.data as any,
        explanation: q.explanation,
        domainId: q.domainId,
        level: q.level,
      })));
      setBossRules(bossCombatRules(profile));
      setBossMeta(visual);
      setBossReady(true);
      setBossConsumed(false);
    } catch {
      setBossReady(false);
    } finally {
      setBossLoading(false);
    }
  }

  function finishRun(summary: DiabloQuizRunSummary & { awardedXp?: number }) {
    const accuracy = summary.totalQuestions > 0 ? summary.correctCount / summary.totalQuestions : 0;
    const resolvedOutcome: "victory" | "defeat" = summary.outcome === "defeat" || accuracy < 0.5 ? "defeat" : "victory";
    setFinalScore({ correct: summary.correctCount, total: summary.totalQuestions, xp: summary.awardedXp ?? summary.xpEarned, timeLeft: summary.timeLeft, bestStreak: summary.bestStreak, outcome: resolvedOutcome, playerHP: summary.playerHP });
    setSessionMastery(summary.masteryByDomain || {});
    setPreviousLearningPath(learningPath);
    setStep("summary");
    fetch("/api/learning/path" + ((summary as any).learningSessionId ? "?sessionId=" + encodeURIComponent((summary as any).learningSessionId) : ""), { cache: "no-store" as any })
      .then((res) => res.json().catch(() => null))
      .then((json) => { if (json?.learningPath) setLearningPath(json.learningPath); })
      .catch(() => {});
    try { const raw = localStorage.getItem("lu_users"); if (raw && onXpChange) { const list = JSON.parse(raw); const activeId = localStorage.getItem("lu_active_user_id"); const active = Array.isArray(list) ? list.find((x: any) => x.id === activeId) : null; if (active) onXpChange(Number(active.xp || 0), Number(active.level || 1)); } } catch {}
    if (step !== "boss" && !bossConsumed && shouldOfferBoss(summary)) buildBossRun(summary);
  }

  return (
    <div className={`luModalOverlay practiceGameOverlay practiceGameOverlay--${kind}`} onMouseDown={() => void exitRun()}>
      <div className={`luModal practiceGameModal practiceGameModal--${step}`} ref={dialogRef} tabIndex={-1} role="dialog" aria-modal="true" aria-label={title} onMouseDown={(e) => e.stopPropagation()} style={{ width: (step === "quiz" || step === "boss") ? "min(96vw, 1800px)" : "min(92vw, 980px)", maxWidth: (step === "quiz" || step === "boss") ? 1800 : 980 }}>
        <div className="luVideoBg" aria-hidden="true">
          <video className="luVideoEl" autoPlay loop muted playsInline preload="metadata"><source src="/video/blackhole-loop.mp4" type="video/mp4" /></video>
          <div className="luVideoVignette" />
        </div>
        {step !== "quiz" && step !== "boss" ? (
          <div className="luModalHeader practiceGameOuterHeader" style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <div className="practiceGameOuterTitle"><b style={{ fontSize: 18 }}>{title}</b><div><small className="luHint">{subtitle}</small></div></div>
            <button className="secondaryBtn gdCloseButton practiceGameExit" type="button" aria-label="Exit" title="Exit" onClick={() => void exitRun()}><span>EXIT</span></button>
          </div>
        ) : null}

        <div className="luModalBody">
          {step === "setup" && (
            <div className="card practiceGameSetupCard" style={{ padding: 14 }}>
              {poolsLoading ? <p role="status">Finding available practice sessions…</p> : poolsError ? <p role="alert">We couldn’t load practice sessions right now. Please try again later.</p> : !selectionReady ? <p>Coming soon — practice questions for this mode are not available yet. Please choose another mode or check back later.</p> : null}
              {selectionReady && kind === "position" && <div style={{ display: "grid", gap: 10 }}><b>Choose your path</b><div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>{trainingPools.map(pool => <button key={pool.key} className={"trackBtn gdActionBlue gdTrackChoice" + (selectedTrainingPool?.key === pool.key ? " active gdTrackChoiceActive" : "")} type="button" onClick={() => setTrainingPoolKey(pool.key)}>{pool.label} ({pool.questionCount})</button>)}</div><small className="luHint">Up to 15 questions • five difficulty tiers • practice questions</small></div>}
              {selectionReady && kind === "cert" && <div style={{ display: "grid", gap: 10 }}><b>Choose a certification pack</b><div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>{certPools.map(pool => <button key={pool.key} className={"trackBtn gdActionBlue gdTrackChoice" + (selectedCertPool?.key === pool.key ? " active gdTrackChoiceActive" : "")} type="button" onClick={() => setCert(pool.certExam as CertTrack)}>{pool.label} ({pool.questionCount})</button>)}</div><small className="luHint">Up to 15 questions • five difficulty tiers • practice questions</small></div>}
              {selectionReady && kind === "test" && <div style={{ display: "grid", gap: 14 }}>
                <div style={{ fontWeight: 800 }}>Choose training mode</div>
                <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                  {([["STANDARD","Standard"],["MISSED_QUESTIONS","Missed Questions"],["WEAK_DOMAIN","Weak Domains"]] as const).map(([k,label]) => <button key={k} className={"trackBtn gdActionBlue gdTrackChoice" + (testMode === k ? " active gdTrackChoiceActive" : "")} type="button" onClick={() => setTestMode(k)}>{label}</button>)}
                </div>
                <div style={{ fontWeight: 800, marginTop: 4 }}>Choose a question bank</div>
                <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                  {testBanks.map((bank) => <button key={bank.domain} className={"trackBtn gdActionBlue gdTrackChoice" + (selectedTestBank?.domain === bank.domain ? " active gdTrackChoiceActive" : "")} type="button" onClick={() => setTestBank(bank.domain)}>{bank.label}{bank.domain !== "MIXED" && bank.questionCount ? ` (${bank.questionCount})` : ""}</button>)}
                </div>
                <div className="muted">15 questions • unseen questions first • adaptive modes use your personal learning history</div>
              </div>}
              {selectionReady && <div style={{ marginTop: 14, display: "flex", justifyContent: "flex-end" }}>
                <button className="primaryBtn gdActionOrange" type="button" disabled={!selectionReady} onClick={() => setStep("quiz")}>START →</button>
              </div>}
            </div>
          )}

          {step === "quiz" && (
            <GameEngine
              key={`practice-run-${kind}-${runNonce}`}
              lane={lane}
              title={title}
              subtitle={subtitle}
              timed={kind === "test"}
              startingPosition={undefined}
              careerPath={kind === "position" ? selectedTrainingPool?.careerPath : undefined}
              industry={kind === "position" ? selectedTrainingPool?.industry : undefined}
              playerPosition={playerPosition ?? defaultPath}
              certExam={kind === "cert" ? selectedCertPool?.certExam : undefined}
              bankDomain={kind === "test" && selectedTestBank?.domain !== "MIXED" ? selectedTestBank?.domain : undefined}
              trainingMode={kind === "test" ? testMode : "STANDARD"}
              exitLabel="EXIT"
              onExit={() => void exitRun()}
              metaLeft={kind === "position" ? `Path: ${selectedTrainingPool?.label || ""}` : kind === "cert" ? `Exam: ${selectedCertPool?.label || ""}` : `Bank: ${selectedTestBank?.label || "Mixed"}`}
              questionCount={15}
              onComplete={finishRun as any}
            />
          )}

          {step === "boss" && bossReady && bossMeta && (
            <GameEngine
              lane={lane}
              title={bossMeta.bossLabel}
              subtitle={`${title} • bonus challenge`}
              timed
              enemyName={bossMeta.bossName}
              playerPosition={playerPosition ?? defaultPath}
              exitLabel="Back"
              onExit={() => setStep("summary")}
              industry={kind === "position" ? selectedTrainingPool?.industry : null}
              careerPath={kind === "position" ? selectedTrainingPool?.careerPath : null}
              certExam={kind === "cert" ? selectedCertPool?.certExam : null}
              bankDomain={kind === "test" ? selectedTestBank?.domain : null}
              metaLeft="Bonus boss"
              metaRight="3 questions"
              questionsOverride={bossQuestions}
              rulesOverride={bossRules}
              encounterType="boss"
              onComplete={(summary: any) => {
                if (summary?.boss?.visual) setBossMeta(summary.boss.visual);
                setBossReward({ xp: Number(summary?.awardedXp || summary?.xpEarned || 0), won: summary?.outcome === "victory" });
                setBossConsumed(true);
                setBossReady(false);
                setStep("summary");
              }}
            />
          )}

          {step === "summary" && (() => {
            const previousReadiness = Number(previousLearningPath?.readinessScore);
            const currentReadiness = Number(learningPath?.readinessScore);
            const readinessDelta = Number.isFinite(previousReadiness) && Number.isFinite(currentReadiness) ? currentReadiness - previousReadiness : 0;
            const weakest = Array.isArray(learningPath?.weakestDomains) ? learningPath.weakestDomains[0] : null;
            const mastery = Number(weakest?.mastery ?? 0);
            const masteryState = mastery >= 85 ? "MASTERED" : mastery >= 70 ? "STRENGTHENED" : mastery >= 50 ? "IMPROVING" : "FOCUS AREA";
            return (
            <div className="card practiceRunSummaryShell" style={{ padding: 14 }}>
              <div className={"practiceRunResultHero " + (finalScore.outcome === "defeat" ? "defeat" : "victory")}>
                <img className="practiceRunResultArt" src={finalScore.outcome === "defeat" ? "/ui/grimdark/flow_game_flow_death_panel_001_001.png" : "/ui/grimdark/flow_game_flow_victory_panel_001_001.png"} alt={finalScore.outcome === "defeat" ? "Defeat" : "Victory"} />
              </div>
              <div className="practiceRunSyncLine"><span>Session complete</span></div>
              <div style={{ marginTop: 12, display: "grid", gap: 10 }}>
                <div className="card" style={{ padding: 12, background: "rgba(255,255,255,0.04)" }}><b>Score</b>: {finalScore.correct} / {finalScore.total}</div>
                {kind === "test" && <div className="card" style={{ padding: 12, background: "rgba(255,255,255,0.04)" }}><b>Time left</b>: {Math.max(0, finalScore.timeLeft || 0)}s</div>}
                {typeof finalScore.bestStreak === "number" ? <div className="card" style={{ padding: 12, background: "rgba(255,255,255,0.04)" }}><b>Best streak</b>: {finalScore.bestStreak}</div> : null}
                {bossMeta && !bossConsumed ? (
                  <div className="card stage7BossSummaryCard">
                    <div className="stage7BossSummaryTitle">{bossMeta.introTitle}</div>
                    <div className="muted stage7BossSummaryCopy">A rare bonus boss battle rolled for this run. Clear it once for bonus XP. After the fight, this run is complete.</div>
                    <div style={{ marginTop: 10, display: "flex", gap: 10, flexWrap: "wrap" }}>
                      <button className="primaryBtn gdActionOrange" type="button" onClick={() => { setBossConsumed(true); setStep("boss"); }} disabled={!bossReady || bossLoading}>{bossLoading ? "Preparing…" : `Start ${bossMeta.bossLabel}`}</button>
                    </div>
                  </div>
                ) : null}
                {bossReward ? <div className="card" style={{ padding: 12, background: bossReward.won ? "rgba(46,204,113,0.08)" : "rgba(255,255,255,0.04)" }}><b>{bossReward.won ? "Boss cleared" : "Boss attempt completed"}</b>: +{bossReward.xp} XP<div className="muted" style={{ marginTop: 6 }}>This bonus fight has been consumed for this run.</div></div> : null}
              </div>
              <div className="stage5SummaryGrid adaptiveSummaryGrid" style={{ marginTop: 12 }}>
                <div className="card adaptiveSummaryCard">
                  <div className="adaptiveSummaryTitle">Adaptive learning focus</div>
                  {weakest ? <div className={`adaptiveMasteryState state-${masteryState.toLowerCase().replaceAll(" ","-")}`}><b>{masteryState}</b><span>{String(weakest.domain || "Skill").replaceAll("_"," ")} • {Math.round(mastery)}%</span></div> : null}
                  {learningPath?.recommendations?.length ? (
                    <div className="adaptiveRecommendationList">
                      {learningPath.recommendations.slice(0, 3).map((item: string, idx: number) => (
                        <div key={idx} className="stage5SummaryNote">{item}</div>
                      ))}
                    </div>
                  ) : <div className="muted">Complete more sessions to build your adaptive path.</div>}
                  {Object.keys(sessionMastery).length ? <div className="adaptiveSessionMastery">
                    <small>This session</small>
                    {Object.entries(sessionMastery).sort((a,b) => Number(a[1]) - Number(b[1])).slice(0,3).map(([domain, mastery]) => <span key={domain}><b>{domain.replaceAll("_"," ")}</b> {Math.round(Number(mastery))}%</span>)}
                  </div> : null}
                </div>
                <div className="card adaptiveSummaryCard">
                  <div className="adaptiveSummaryTitle">Readiness snapshot</div>
                  <div className="stage5SummaryMetric">{typeof learningPath?.readinessScore === "number" ? `${learningPath.readinessScore}%` : "—"}</div>
                  <div className="muted">Momentum: {learningPath?.momentum || "BUILDING"}</div>
                  {readinessDelta > 0 ? <div className="adaptiveProgressCongrats">↑ Readiness improved {readinessDelta} point{readinessDelta === 1 ? "" : "s"}. Keep going.</div> : null}
                  <div className="adaptiveReadinessNote">Readiness reflects your stored mastery across learning domains, not just this run's score.</div>
                </div>
              </div>
              <div className="practiceSummaryActions">
                {!bossReward ? <button className="primaryBtn gdActionOrange" type="button" onClick={() => setStep("setup")}>Try again</button> : null}
                <button className="primaryBtn gdActionBlue" type="button" onClick={onClose}>{bossReward ? "Finish" : "Done"}</button>
              </div>
            </div>
          )})()}
        </div>
      </div>
    </div>
  );
}
