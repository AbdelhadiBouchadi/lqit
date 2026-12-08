"use client";

import { QueryErrorResetBoundary } from "@tanstack/react-query";
import { type ReactNode, Suspense } from "react";
import { ErrorBoundary } from "react-error-boundary";

interface Props {
  children: ReactNode;
  loading: ReactNode;
  error: (retry: () => void) => ReactNode;
}

// «Réessayer» must also reset the failed query, or the suspense query throws its cached error again;
// a client file because a Server Component can't pass the `error` function
export const QueryBoundary = ({ children, loading, error }: Props) => (
  <QueryErrorResetBoundary>
    {({ reset }) => (
      <Suspense fallback={loading}>
        <ErrorBoundary onReset={reset} fallbackRender={({ resetErrorBoundary }) => error(resetErrorBoundary)}>
          {children}
        </ErrorBoundary>
      </Suspense>
    )}
  </QueryErrorResetBoundary>
);
