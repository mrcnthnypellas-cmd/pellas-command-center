import { Component, type ReactNode } from 'react';
import { store } from '@/state/store';

/** Last resort: a screen that fails shows a way forward instead of a blank page. */
export class Crash extends Component<{ children: ReactNode }, { failed: boolean; note: string }> {
  state = { failed: false, note: '' };
  static getDerivedStateFromError() { return { failed: true }; }
  render() {
    if (!this.state.failed) return this.props.children;
    const copy = async () => {
      try { await navigator.clipboard.writeText(JSON.stringify(store().ws, null, 1)); this.setState({ note: 'Your records are copied. Paste them somewhere safe.' }); }
      catch { this.setState({ note: 'Copying is blocked in this browser.' }); }
    };
    return (
      <div className="grid min-h-full place-items-center p-6">
        <div role="alert" className="panel w-full max-w-lg p-7">
          <h1 className="font-display text-[28px] leading-tight">This screen could not open</h1>
          <p className="mt-3 text-soft">Your records are still saved. Go back to the dashboard. If that fails too, copy your records, then sign out.</p>
          <div className="mt-6 flex flex-wrap gap-2">
            <button type="button" className="btn btn-gold" onClick={() => { window.location.hash = 'dashboard'; this.setState({ failed: false, note: '' }); }}>Go to dashboard</button>
            <button type="button" className="btn btn-line" onClick={copy}>Copy my records</button>
            <button type="button" className="btn btn-line" onClick={async () => { await store().logout(true); window.location.hash = 'sign-in'; this.setState({ failed: false, note: '' }); }}>Sign out</button>
          </div>
          {this.state.note && <p className="mt-4 text-sm text-soft">{this.state.note}</p>}
        </div>
      </div>
    );
  }
}
