import {
  type ReactNode,
} from "react";
import {
  useInterviewQuestion,
} from "../../hooks/interview/useInterviewQuestion";

import {
  useInterviewFeedback,
} from "../../hooks/interview/useInterviewFeedback";

import { InterviewContext } from "./interview-context";
interface Props {
  children: ReactNode;
}

export function InterviewProvider({
  children,
}: Props) {
  const question =
    useInterviewQuestion();

  const feedback =
    useInterviewFeedback();

  return (
    <InterviewContext.Provider
      value={{
        question,
        feedback,
      }}
    >
      {children}
    </InterviewContext.Provider>
  );
}
