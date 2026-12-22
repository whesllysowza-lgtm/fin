import { useState } from "react";
import { parseMoney } from "../lib/financeSafety";
import { pressAmountPad, startAmountPad } from "../lib/entryAmountPad";

const keys = ["1","2","3","4","5","6","7","8","9",",","0","backspace"];
/** A real button-only keypad: no editable input, no Android IME, no window resize. */
export default function EntryAmountPad({ initialValue, onCancel, onConfirm }: { initialValue: number; onCancel: () => void; onConfirm: (value: number) => void }) {
  const [amount, setAmount] = useState(() => startAmountPad(initialValue));
  const parsed = parseMoney(amount.text);
  const valid = Number.isFinite(parsed) && parsed > 0;
  const [error, setError] = useState(false);
  const press = (key: string) => { setAmount(current => pressAmountPad(current, key)); setError(false); };
  const confirm = () => { if (!valid) { setError(true); return; } onConfirm(parsed); };
  return <>
    <div className="edit-entry-fields entry-amount-pad">
      <div className="entry-amount-display">
        <span className="field-label">NOVO VALOR</span>
        <output aria-label="Valor digitado" aria-live="polite" data-replace={amount.replace}>R$ {amount.text || "0"}</output>
        <button type="button" className="entry-amount-clear" onClick={() => press("clear")}>Limpar</button>
      </div>
      <div className="entry-amount-keys" role="group" aria-label="Teclado de valor">
        {keys.map(key => <button key={key} type="button" aria-label={key === "backspace" ? "Apagar último dígito" : key === "," ? "Vírgula" : key} onClick={() => press(key)}>{key === "backspace" ? "⌫" : key}</button>)}
      </div>
      {error && <p className="entry-amount-error" role="alert">Digite um valor maior que zero, com até duas casas decimais.</p>}
    </div>
    <div className="month-modal-actions edit-entry-actions">
      <button type="button" className="modal-cancel" onClick={onCancel}>Voltar</button>
      <button type="button" className="modal-confirm" onClick={confirm}>Confirmar valor</button>
    </div>
  </>;
}
