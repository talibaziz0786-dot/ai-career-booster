import { createContext, useContext } from "react";
import type { useInterviewQuestion } from "../../hooks/interview/useInterviewQuestion";
import type { useInterviewFeedback } from "../../hooks/interview/useInterviewFeedback";
interface InterviewContextValue {
  question: ReturnType<
    typeof useInterviewQuestion
  >;

  feedback: ReturnType<
    typeof useInterviewFeedback
  >;
}

export const InterviewContext =
  createContext<InterviewContextValue | null>(
    null
  );

export function useInterview() {
  const context =
    useContext(InterviewContext);

  if (!context) {
    throw new Error(
      "useInterview must be used inside InterviewProvider."
    );
  }

  return context;
}