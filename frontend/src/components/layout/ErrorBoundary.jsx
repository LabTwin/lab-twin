import { Component } from "react";

export default class ErrorBoundary extends Component {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error) {
    console.error("LabTwin screen failed to render", error);
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div role="alert" className="max-w-md mx-auto text-center py-20 px-5">
        <p className="font-display text-lg font-semibold text-forest">This page ran into a problem</p>
        <p className="text-sm text-forest/60 mt-2">
          Your data is safe. Reload the page to try again; if it keeps happening, tell an administrator.
        </p>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="mt-5 px-4 py-2.5 rounded-full text-sm font-medium bg-forest text-cream hover:bg-forest-light"
        >
          Reload
        </button>
      </div>
    );
  }
}
