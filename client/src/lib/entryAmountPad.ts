export type AmountPadState = { text: string; replace: boolean };
export function startAmountPad(value: number): AmountPadState {
  return { text: Number.isFinite(value) && value >= 0 ? value.toLocaleString("pt-BR", { useGrouping: false, minimumFractionDigits: 2, maximumFractionDigits: 2 }) : "", replace: true };
}
export function pressAmountPad(state: AmountPadState, key: string): AmountPadState {
  if (key === "clear") return { text: "", replace: false };
  if (key === "backspace") return { text: state.text.slice(0, -1), replace: false };
  if (key !== "," && !/^\d$/.test(key)) return state;
  const text = state.replace ? "" : state.text;
  if (key === ",") return text.includes(",") ? state : { text: (text || "0") + ",", replace: false };
  const decimals = text.split(",")[1];
  if (decimals !== undefined && decimals.length >= 2) return state;
  if (text.length >= 17) return state;
  return { text: (text === "0" ? "" : text) + key, replace: false };
}
