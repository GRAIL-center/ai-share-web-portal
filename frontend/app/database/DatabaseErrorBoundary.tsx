"use client";

import { Component, type ErrorInfo, type ReactNode } from "react";
import { API_ERROR_MESSAGE } from "@/lib/api";

type Props = { children: ReactNode };
type State = { hasError: boolean };

export default class DatabaseErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false };

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  componentDidCatch(_error: Error, _info: ErrorInfo) {}

  render() {
    if (this.state.hasError) {
      return (
        <div className="mx-auto max-w-2xl px-4 py-16 text-center">
          <h1 className="text-2xl font-bold text-[#111827]">Database Explorer</h1>
          <p className="mt-4 text-[#6b7280]">{API_ERROR_MESSAGE}</p>
        </div>
      );
    }
    return this.props.children;
  }
}
