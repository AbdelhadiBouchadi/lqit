"use client";

import type { ReactNode } from "react";
import { ErrorBoundary } from "react-error-boundary";

// the breadcrumb slot renders beside the page, outside its error boundary: a crumb that fails shows nothing
export const CrumbBoundary = ({ children }: { children: ReactNode }) => <ErrorBoundary fallback={null}>{children}</ErrorBoundary>;
