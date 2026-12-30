/** Visual stepper for existing task progress. No state or side effects. */
export function Step({ n, title, value, done, active }: { n: number; title: string; value: string | null; done: boolean; active: boolean }) {
  return (
    <div className="flow-step" data-step-state={done ? "done" : active ? "current" : "future"} aria-current={active ? "step" : undefined}>
      <div className="flow-step-track" aria-hidden="true"><span className="flow-step-point">{done ? "✓" : n}</span></div>
      <div className="flow-step-title">{title}</div>
      {value && <div className="flow-step-value code" title={value}>{value}</div>}
    </div>
  );
}
