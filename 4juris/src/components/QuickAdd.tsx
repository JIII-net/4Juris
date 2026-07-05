"use client";
import { useState } from "react";
import { createDocketEvent } from "@/domains/docket/actions";
import { addFeeEntry } from "@/domains/money/actions";

export default function QuickAdd({ matters }: { matters: { id: string; title: string }[] }) {
  const [tab, setTab] = useState<"hearing" | "fee">("hearing");
  return (
    <main>
      <h1>Quick add</h1>
      <div role="tablist" aria-label="Entry type" style={{ display: "flex", gap: 8, margin: "8px 0 16px" }}>
        <button role="tab" aria-selected={tab === "hearing"} className={tab === "hearing" ? "primary" : ""}
          onClick={() => setTab("hearing")}>Hearing / deadline</button>
        <button role="tab" aria-selected={tab === "fee"} className={tab === "fee" ? "primary" : ""}
          onClick={() => setTab("fee")}>Fee</button>
      </div>

      {tab === "hearing" ? (
        <form action={createDocketEvent} className="card">
          <label htmlFor="h-matter">Case</label>
          <select id="h-matter" name="matter_id" required>
            {matters.map((m) => <option key={m.id} value={m.id}>{m.title}</option>)}
          </select>
          <label htmlFor="h-kind">Type</label>
          <select id="h-kind" name="kind" defaultValue="hearing">
            <option value="hearing">Hearing</option>
            <option value="deadline">Filing deadline</option>
            <option value="meeting">Meeting</option>
            <option value="todo">To-do</option>
          </select>
          <label htmlFor="h-title">Title</label>
          <input id="h-title" name="title" required placeholder="Pre-trial conference" />
          <label htmlFor="h-due">Date and time (blank = unscheduled / sine die)</label>
          <input id="h-due" name="due_at" type="datetime-local" />
          <label htmlFor="h-loc">Location</label>
          <input id="h-loc" name="location" placeholder="RTC Branch 19, Imus" />
          <button className="primary" type="submit">Add and arm reminders</button>
        </form>
      ) : (
        <form action={addFeeEntry} className="card">
          <label htmlFor="f-matter">Case</label>
          <select id="f-matter" name="matter_id" required>
            {matters.map((m) => <option key={m.id} value={m.id}>{m.title}</option>)}
          </select>
          <label htmlFor="f-kind">Fee type</label>
          <select id="f-kind" name="kind" defaultValue="appearance">
            <option value="appearance">Appearance fee</option>
            <option value="acceptance">Acceptance fee</option>
            <option value="fixed">Fixed fee</option>
            <option value="hourly">Hourly</option>
            <option value="other">Other</option>
          </select>
          <label htmlFor="f-desc">Description</label>
          <input id="f-desc" name="description" required placeholder="Hearing appearance" />
          <label htmlFor="f-amount">Amount</label>
          <input id="f-amount" name="amount" required inputMode="decimal" placeholder="3,500" />
          <button className="primary" type="submit">Log fee</button>
        </form>
      )}
    </main>
  );
}
