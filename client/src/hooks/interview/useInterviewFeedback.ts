import { useCallback } from "react";

import { useNavigate } from "react-router-dom";

import { useInterviewStore } from "../../store/interview-store";

import {
  InterviewAPI,
} from "../../services/interview/interview.api";

import toast from "react-hot-toast";
import axios from "axios";

export function useInterviewFeedback() {

  const navigate =
    useNavigate();

  const {

    category,

    difficulty,

    interviewType,

    language,

    history,

    currentAnswer,

    resumeSkills,

    selectedSkills,

    feedbackLoading,

    setFeedbackLoading,

    setCareerInsights,

    setInterviewResult,

    updateHistoryEvaluation,

    endInterview,

  } = useInterviewStore();

  const generateInterviewResult =
    useCallback(async () => {

      if (
        feedbackLoading
      ) {
        return;
      }

      try {

        setFeedbackLoading(
          true
        );

        /* =====================================
           Answers
        ===================================== */

        /* =====================================
           History
        ===================================== */

        const finalHistory =
          history.map(
            (item) => ({
              ...item,
            })
          );

        if (

          currentAnswer.trim() &&

          finalHistory.length > 0

        ) {

          finalHistory[
            finalHistory.length - 1
          ] = {

            ...finalHistory[
              finalHistory.length - 1
            ],

            answer:
              currentAnswer,

          };

        }

        if (
          finalHistory.length === 0
        ) {

         toast.error(
  "Interview history is empty."
);

return;
        }

        if (

          finalHistory.some(
            (item) =>
              !item.answer?.trim()
          )

        ) {

          toast.error(
  "Please answer all questions before ending the interview."
);

return;

        }

        const finalAnswers = finalHistory.map(item => item.answer ?? "");

        /* =====================================
           Feedback
        ===================================== */

        const feedback =
          await InterviewAPI.generateInterviewFeedback({

            history:
              finalHistory,

            answers:
              finalAnswers,

            language,

            skills:

              selectedSkills.length > 0

                ? selectedSkills

                : resumeSkills,

          });

        setInterviewResult(
          feedback.data
        );

        if (
          finalHistory.length > 0
        ) {

          updateHistoryEvaluation(

            finalHistory.length - 1,

            {

              score:
                feedback.data.overallScore,

              feedback:
                feedback.data.recruiterVerdict,

              strengths:
                feedback.data.strengths,

              weaknesses:
                feedback.data.weaknesses,

            }

          );

        }

        // Reuse feedback for the report without a second billable AI request.
        setCareerInsights({ focusAreas: feedback.data.weaknesses ?? [],
          recommendedProjects: [], careerAdvice: feedback.data.recruiterVerdict ?? "" });

        /* =====================================
           Save Session
        ===================================== */

        try {
        await InterviewAPI.saveInterviewSession({

          category,

          difficulty,

          interviewType,

          language,

          skills:

            selectedSkills.length > 0

              ? selectedSkills

              : resumeSkills,

          history:
            finalHistory,
          questions: finalHistory.map(item => item.question),
          answers: finalAnswers,
          technicalScore: feedback.data.technicalScore,
          communicationScore: feedback.data.communicationScore,
          confidenceScore: feedback.data.confidenceScore,
          improvements: feedback.data.improvements,

          overallScore:
            feedback.data.overallScore,

          recruiterVerdict:
            feedback.data.recruiterVerdict,

          strengths:
            feedback.data.strengths,

          weaknesses:
            feedback.data.weaknesses,

          recommendations: feedback.data.improvements ?? [],

        });
        } catch {
          toast.error("Report generated, but saving history failed.");
        }

        toast.success(
  "Interview completed successfully."
);

endInterview();

navigate(
  "/interview-result"
);

      } catch (error) {

        const message = axios.isAxiosError<{ message?: string }>(error)
          ? error.response?.data?.message : undefined;
        toast.error(message ?? "Unable to generate interview report. Please try again.");

      } finally {

        setFeedbackLoading(
          false
        );

      }

    }, [

      category,

      currentAnswer,

      difficulty,

      endInterview,

      feedbackLoading,

      history,

      interviewType,

      language,

      navigate,

      resumeSkills,

      selectedSkills,

      setCareerInsights,

      setFeedbackLoading,

      setInterviewResult,

      updateHistoryEvaluation,

    ]);

  return {

    generateInterviewResult,

    feedbackLoading,

  };

}
