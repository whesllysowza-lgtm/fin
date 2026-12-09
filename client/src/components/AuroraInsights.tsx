import { useEffect, useRef, useState } from "react";
import { expenseGroups, sumMoney } from "@/lib/financeSafety";

const brl = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const colors = ["#35d69f", "#4ba6d5", "#eac16c", "#e58b99", "#9baccd", "#8cc5b9"];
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
  return <div className="aurora-ring" role="img" aria-label={`${Math.round(percent)}% do salário disponível`}><svg viewBox="0 0 100 100" aria-hidden="true" focusable="false"><g transform="rotate(-90 50 50)"><circle cx="50" cy="50" r="43" className="aurora-ring-track" /><circle cx="50" cy="50" r="43" pathLength="100" className="aurora-ring-arc" strokeDasharray={`${percent} 100`} /></g><text x="50" y="48" textAnchor="middle" className="aurora-ring-value">{Math.round(percent)}%</text><text x="50" y="64" textAnchor="middle" className="aurora-ring-label">disponível</text></svg></div>;
}

export default function AuroraInsights({ items }: { items: Item[] }) {
  const all = expenseGroups(items).filter(x => x.value > 0).sort((a, b) => b.value - a.value);
  const data = all.length > 6 ? [...all.slice(0, 5), { name: "Outras categorias", value: sumMoney(all.slice(5).map(x => x.value)) }] : all;
  const total = sumMoney(data.map(x => x.value));
  let cursor = 0;
  const stops = data.map((x, i) => { const start = cursor; cursor += 100 * x.value / total; return `${colors[i]} ${start}% ${cursor}%`; });
  return <div className="aurora-insights">
    <section className="aurora-glass aurora-chart"><div className="aurora-section-heading"><h2>Distribuição de despesas</h2><small>Perfil e mês selecionados</small></div>
      {total > 0 ? <div className="aurora-chart-body"><div className="aurora-donut" style={{ background: `conic-gradient(${stops.join(",")})` }} aria-hidden="true"><div><b>{items.length}</b><small>lançamentos</small></div></div><ul className="aurora-legend">{data.map((x, i) => <li key={i}><i style={{ background: colors[i] }} aria-hidden="true" /><span>{x.name}</span><strong>{brl.format(x.value)}</strong></li>)}</ul></div> : <p className="aurora-empty">Nenhuma despesa positiva neste período.</p>}
    </section>
    <details className="aurora-glass aurora-recent"><summary>Últimos lançamentos</summary>
    {items.length ? [...items].sort((a, b) => b.id - a.id).slice(0, 4).map((x, i) => <div className="aurora-entry" key={`${x.id}-${i}`}><span className="aurora-entry-icon" aria-hidden="true">↗</span><div><strong>{x.expense}</strong><small>{x.origin}</small></div><b>{brl.format(x.value)}</b></div>) : <p className="aurora-empty">Nenhum lançamento neste período.</p>}</details>
  </div>;
}
