/** Header of a floor job: coloured icon, the job's name and one line on how it works. */
export function FlowHead({ icon, title, sub, tone }: { icon: React.ReactNode; title: string; sub?: string; tone: string }) {
  return (
    <div className="flow-head flex items-center gap-4">
      <span className={`chip h-12 w-12 [&_svg]:h-6 [&_svg]:w-6 ${tone}`}>{icon}</span>
      <div className="leading-tight">
        <h1>{title}</h1>
        {sub && <div className="mt-0.5 text-[0.9375rem] text-slate-500">{sub}</div>}
      </div>
    </div>
  );
}
