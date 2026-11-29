import React from "react";
import GameHistoryButton from "./GameHistoryButton.jsx";
import { Check, Pencil, Timer, WalletCards } from "lucide-react";
import { baht, formatPlayedDuration } from "./badmintonLogic.js";

export default function PaymentRow({ dashboard, row, extraLabel, perRoundAwaitingClose, onTogglePayment, onEditBill }) {
  const awaitingClose = perRoundAwaitingClose && !row.billingFinalized;
  const actionLabel = row.paid ? "จ่ายแล้ว" : row.billingFinalized ? "รับเงิน" : awaitingClose ? "รอจบรอบ" : "สรุปยอด";
  const ActionIcon = row.paid ? Check : awaitingClose ? Timer : WalletCards;

  return (
    <article className={`badminton-pay-row ${row.billingFinalized ? "is-billed" : ""} ${row.paid ? "is-paid" : ""}`}>
      <div className="badminton-pay-person">
        <strong>{row.signupOrder ? `${row.signupOrder}. ` : ""}<GameHistoryButton dashboard={dashboard} memberId={row.memberId}>{row.name}</GameHistoryButton></strong>
        <span className="badminton-pay-duration" title="จำนวนเกมที่จบแล้วในรอบนี้">{formatPlayedDuration(row.playedMinutes)} · {row.completedGames || 0} รอบ</span>
        {extraLabel ? <details className="badminton-pay-extras">
          <summary>{extraLabel}</summary>
          <div>{(row.extraCharges || []).map((charge) => <span key={charge.id || `${charge.name}-${charge.unitPrice}`}>
            {charge.name} × {charge.quantity || 1} = {baht(Number(charge.unitPrice) * Number(charge.quantity || 1))} บาท
          </span>)}</div>
        </details> : null}
        <small>{row.billingFinalized
          ? `${row.paid ? "ชำระแล้ว" : row.memberVisible === false ? "สรุปยอดแล้ว · ยังไม่ส่งยอด" : "สรุปยอดแล้ว · รอชำระ"}${row.overpaymentAmount > 0 ? ` · โอนเกิน ${baht(row.overpaymentAmount)} บาท` : ""}`
          : awaitingClose ? "รอจบรอบก่อนสรุปยอด" : "ยังไม่ได้สรุปยอด"}</small>
      </div>
      <strong className={`badminton-pay-amount ${row.billingFinalized ? "" : "is-unfinalized"}`}>
        {row.billingFinalized ? `${baht(row.billedAmount)} บาท` : "ยังไม่สรุป"}
        {row.billingFinalized && !row.paid ? <button
          aria-label={`แก้ยอดเรียกเก็บของ ${row.name}`}
          className="badminton-edit-bill"
          onClick={() => onEditBill(row)}
          title="แก้ยอดเรียกเก็บ"
          type="button"
        ><Pencil size={13} /></button> : null}
      </strong>
      <button
        className={row.paid ? "is-paid" : row.billingFinalized ? "is-awaiting" : ""}
        disabled={awaitingClose}
        onClick={() => onTogglePayment(row)}
        type="button"
      ><ActionIcon size={16} /> {actionLabel}</button>
    </article>
  );
}
