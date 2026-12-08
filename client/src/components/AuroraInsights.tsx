import { useEffect, useRef, useState } from "react";

const brl = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const colors = ["#a797ff", "#71e5d1", "#f3ca83", "#729df4", "#e1a0ed", "#f19bb6"];
type Item = { id: number; expense: string; origin: string; value: number };

export function AuroraMoney({ value }: { value: number }) {
  const [display, setDisplay] = useState(value);
  const last = useRef(value);
  useEffect(() => {
    const from = last.current;
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (media.matches || from === value || !Number.isFinite(value)) { last.current = value; setDisplay(value); return; }
    let frame = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / 400);
      last.current = from + (value - from) * (1 - (1 - t) ** 3);
      setDisplay(last.current);
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    const stop = () => { cancelAnimationFrame(frame); if (media.matches) { last.current = value; setDisplay(value); } };
    media.addEventListener("change", stop);
    frame = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(frame); media.removeEventListener("change", stop); };
  }, [value]);
  return <span className="aurora-money"><span className="sr-only">{brl.format(value)}</span><span aria-hidden="true">{brl.format(display)}</span></span>;
}

export function AuroraBalanceRing({ salary, leftover }: { salary: number; leftover: number }) {
  if (!(salary > 0)) return null;
  const percent = Math.max(0, Math.min(100, leftover / salary * 100));
  return <div className="aurora-ring" role="img" aria-label={`${Math.round(percent)}% do salário disponível`}><svg viewBox="0 0 72 72" aria-hidden="true"><circle cx="36" cy="36" r="29" className="aurora-ring-track" /><circle cx="36" cy="36" r="29" pathLength="100" className="aurora-ring-arc" strokeDasharray={`${percent} 100`} /></svg><span><b>{Math.round(percent)}%</b><small>disponível</small></span></div>;
}

export default function AuroraInsights({ items }: { items: Item[] }) {
  const grouped = new Map<string, number>();
  for (const item of items) grouped.set(item.expense, (grouped.get(item.expense) || 0) + item.value);
  const all = Array.from(grouped, ([name, value]) => ({ name, value })).filter(x => x.value > 0).sort((a, b) => b.value - a.value);
  const data = all.length > 6 ? [...all.slice(0, 5), { name: "Outras categorias", value: all.slice(5).reduce((s, x) => s + x.value, 0) }] : all;
  const total = data.reduce((s, x) => s + x.value, 0);
  let cursor = 0;
  const stops = data.map((x, i) => { const start = cursor; cursor += 100 * x.value / total; return `${colors[i]} ${start}% ${cursor}%`; });
  return <div className="aurora-insights">
    <section className="aurora-glass aurora-chart"><div className="aurora-section-heading"><h2>Distribuição de despesas</h2><small>Perfil e mês selecionados</small></div>
      {total > 0 ? <div className="aurora-chart-body"><div className="aurora-donut" style={{ background: `conic-gradient(${stops.join(",")})` }} aria-hidden="true"><div><b>{items.length}</b><small>lançamentos</small></div></div><ul className="aurora-legend">{data.map((x, i) => <li key={i}><i style={{ background: colors[i] }} aria-hidden="true" /><span>{x.name}</span><strong>{brl.format(x.value)}</strong></li>)}</ul></div> : <p className="aurora-empty">Nenhuma despesa positiva neste período.</p>}
    </section>
    <section className="aurora-glass aurora-recent"><div className="aurora-section-heading"><h2>Lançamentos</h2><small>Últimos registros</small></div>
    {items.length ? [...items].sort((a, b) => b.id - a.id).slice(0, 4).map((x, i) => <div className="aurora-entry" key={`${x.id}-${i}`}><span className="aurora-entry-icon" aria-hidden="true">↗</span><div><strong>{x.expense}</strong><small>{x.origin}</small></div><b>{brl.format(x.value)}</b></div>) : <p className="aurora-empty">Nenhum lançamento neste período.</p>}</section>
  </div>;
}
