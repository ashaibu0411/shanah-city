"use client";

import { MarriageCounselorPremaritalProgramPanel } from "@/components/marriage/MarriageCounselorPremaritalProgramPanel";
import { marriagePremium } from "@/components/marriage/marriage-counseling-premium";
import { PREMARITAL_PROGRAM_SESSIONS } from "@/lib/marriage-premarital-eight-session-program";
import type { MarriageCounselorPremaritalProgramView } from "@/lib/marriage-premarital-program-server";

function previewProgram(): MarriageCounselorPremaritalProgramView {
  return {
    programKey: "premarital-eight-session-v1",
    paused: false,
    extraSessionCount: 0,
    currentSessionKey: PREMARITAL_PROGRAM_SESSIONS[2]?.sessionKey ?? null,
    sessionsCompleted: 2,
    sessionsTotal: PREMARITAL_PROGRAM_SESSIONS.length,
    sessions: PREMARITAL_PROGRAM_SESSIONS.map((session, index) => ({
      ...session,
      status: index < 2 ? "completed" : index === 2 ? "in_progress" : "not_started",
      privateNotes: "",
      checklistCompleted: {},
      linkedModulesDetailed: session.linkedModules.map((link) => ({
        moduleId: link.moduleId,
        title: link.moduleId.replace(/-/g, " "),
        recommendedForSession: link.recommendedForSession,
        bothSubmitted: index < 2,
      })),
      homeworkRows: [],
      suggestedHomeworkTemplateKeys: session.homeworkTemplateKeys,
    })),
  };
}

export function MarriageReadingPreview() {
  const program = previewProgram();
  return (
    <>
      <div className={marriagePremium.page}>
        <div className={marriagePremium.inset}>
          <div className={marriagePremium.hero}>
            <p className={marriagePremium.sectionLabel}>Marriage &amp; Relationships</p>
            <h1 className={marriagePremium.heroTitle}>Before We Say “I Do”</h1>
            <p className={marriagePremium.heroLead}>
              Prepare together at your own pace, with counselor guidance where applicable.
            </p>
          </div>
          <div className={`${marriagePremium.questionCard} mt-4`}>
            <p className="text-base font-medium leading-snug">
              How do you hope to pray together during the week?
            </p>
            <div className="mt-3 grid gap-2">
              <div className={`${marriagePremium.optionBtn} ${marriagePremium.optionActive}`}>
                A short prayer at the end of the day
              </div>
              <div className={marriagePremium.optionBtn}>We have not decided yet</div>
            </div>
          </div>
        </div>
      </div>
      <div className={marriagePremium.counselorDashboardPage}>
        <div className={marriagePremium.counselorDashboardInset}>
          <MarriageCounselorPremaritalProgramPanel
            journeyId="preview-journey"
            program={program}
            onRefresh={async () => {}}
            onError={() => {}}
          />
        </div>
      </div>
    </>
  );
}
