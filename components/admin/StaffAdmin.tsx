"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { addStaffAction, changeStaffRoleAction, resendStaffInviteAction, setStaffActiveAction, setStaffBranchAction } from "@/actions/staff";
import { unwrap, type ActionResult } from "@/lib/action-result";
import type { StaffRow } from "@/lib/staff-service";

const field = "h-10 px-3 rounded-lg bg-neutral-950 border border-neutral-700 text-white text-sm focus:outline-none focus:border-[#F29F05]";
const card = "rounded-2xl border border-neutral-800 bg-neutral-900/60 p-6";
const btn = "px-4 py-2 rounded-lg bg-[#F29F05] text-[#2A0505] text-xs font-extrabold hover:bg-[#D98C00] disabled:opacity-50";

const LABEL: Record<string, string> = {
  SYSTEM_ADMIN: "System Admin",
  ADMIN: "Admin",
  KITCHEN_STAFF: "Kitchen Staff",
  DELIVERY_AGENT: "Delivery Agent",
};

interface Props {
  staff: StaffRow[];
  me: { id: string; role: string };
  /** With more than one, each member can be linked to the branch they work at */
  branches?: { id: string; name: string }[];
}

export const StaffAdmin: React.FC<Props> = ({ staff, me, branches = [] }) => {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [link, setLink] = useState<string | null>(null);
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [role, setRole] = useState("KITCHEN_STAFF");

  const isSystem = me.role === "SYSTEM_ADMIN";
  // Admins can only manage kitchen / delivery staff; only a System Admin handles admin roles.
  const manageable = (r: string) => isSystem || r === "KITCHEN_STAFF" || r === "DELIVERY_AGENT";
  const roleOptions = isSystem ? ["KITCHEN_STAFF", "DELIVERY_AGENT", "ADMIN", "SYSTEM_ADMIN"] : ["KITCHEN_STAFF", "DELIVERY_AGENT"];

  const run = async <T,>(call: () => Promise<ActionResult<T>>, okText: (r: T) => string) => {
    setBusy(true);
    setMsg(null);
    setLink(null);
    try {
      const r = unwrap(await call());
      setMsg({ ok: true, text: okText(r) });
      const invite = r as { inviteUrl?: string } | undefined;
      if (invite?.inviteUrl) setLink(invite.inviteUrl);
      router.refresh();
      return true;
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : "Something went wrong" });
      return false;
    } finally {
      setBusy(false);
    }
  };

  const inviteText = (r: { created: boolean; emailed: boolean; inviteUrl?: string }) =>
    !r.created
      ? "That customer now has this role and keeps their own password."
      : r.emailed
        ? "Added. We emailed them a link to set their password."
        : "Added, but the email couldn't be sent. Copy the link below and send it to them yourself.";

  return (
    <div className="space-y-6">
      {msg && <p className={`text-sm font-semibold ${msg.ok ? "text-[#F29F05]" : "text-red-400"}`}>{msg.text}</p>}
      {link && (
        <div className="rounded-xl border border-[#CCC460]/40 bg-[#CCC460]/5 p-3">
          <p className="text-xs text-neutral-300 mb-1">Setup link (works for 3 days, share it only with that person):</p>
          <input readOnly value={link} onFocus={(e) => e.currentTarget.select()} className={`${field} w-full text-xs`} aria-label="Setup link" />
        </div>
      )}

      <section className={card}>
        <h2 className="text-lg font-extrabold text-white mb-1">Add a team member</h2>
        <p className="text-xs text-neutral-500 mb-4">They get an email to choose their own password, so you never handle it. If they already have a customer account, it is upgraded.</p>
        <div className="flex flex-wrap items-end gap-3">
          <label className="text-xs text-neutral-400">
            Name
            <input className={`${field} block w-44 mt-1`} value={name} onChange={(e) => setName(e.target.value)} />
          </label>
          <label className="text-xs text-neutral-400">
            Email
            <input type="email" className={`${field} block w-60 mt-1`} value={email} onChange={(e) => setEmail(e.target.value)} />
          </label>
          <label className="text-xs text-neutral-400">
            Role
            <select className={`${field} block w-44 mt-1`} value={role} onChange={(e) => setRole(e.target.value)}>
              {roleOptions.map((r) => (
                <option key={r} value={r}>
                  {LABEL[r]}
                </option>
              ))}
            </select>
          </label>
          <button
            type="button"
            className={btn}
            disabled={busy}
            onClick={async () => {
              if (await run(() => addStaffAction({ email, name, role }), inviteText)) {
                setEmail("");
                setName("");
              }
            }}
          >
            Add member
          </button>
        </div>
      </section>

      <section className={card}>
        <h2 className="text-lg font-extrabold text-white mb-4">Team ({staff.length})</h2>
        <ul className="divide-y divide-neutral-800">
          {staff.map((s) => {
            const isMe = s.id === me.id;
            const can = manageable(s.role) && !isMe;
            return (
              <li key={s.id} className="py-3 flex flex-wrap items-center gap-3">
                <div className="min-w-0 flex-1">
                  <p className="font-bold text-white truncate">
                    {s.name || s.email}
                    {isMe && <span className="ml-2 text-[10px] font-bold text-neutral-500">YOU</span>}
                    {!s.isActive && <span className="ml-2 text-[10px] font-bold text-red-400">SWITCHED OFF</span>}
                    {s.pendingInvite && <span className="ml-2 text-[10px] font-bold text-[#CCC460]">INVITE PENDING</span>}
                  </p>
                  <p className="text-xs text-neutral-500 truncate">{s.email}</p>
                </div>

                {can ? (
                  <select
                    aria-label={`Role for ${s.name || s.email}`}
                    className={`${field} w-44`}
                    value={s.role}
                    disabled={busy}
                    onChange={(e) => {
                      const next = e.target.value;
                      if (next === "CUSTOMER" && !window.confirm(`Remove ${s.name || s.email} from the team? They keep a normal customer account.`)) return;
                      run(() => changeStaffRoleAction(s.id, next), () => (next === "CUSTOMER" ? "Removed from the team" : `Now ${LABEL[next]}`));
                    }}
                  >
                    {roleOptions.map((r) => (
                      <option key={r} value={r}>
                        {LABEL[r]}
                      </option>
                    ))}
                    {/* a role this person already holds must stay selectable so the box shows it */}
                    {!roleOptions.includes(s.role) && <option value={s.role}>{LABEL[s.role]}</option>}
                    <option value="CUSTOMER">Remove from team</option>
                  </select>
                ) : (
                  <span className="text-xs font-bold text-neutral-300 w-44">{LABEL[s.role]}</span>
                )}

                {branches.length > 1 &&
                  (can ? (
                    <select
                      aria-label={`Branch for ${s.name || s.email}`}
                      className={`${field} w-40`}
                      value={s.branchId ?? ""}
                      disabled={busy}
                      onChange={(e) => {
                        const id = e.target.value || null;
                        run(() => setStaffBranchAction(s.id, id), () => (id ? `Now sees ${branches.find((b) => b.id === id)?.name} orders only` : "Now sees every branch"));
                      }}
                    >
                      <option value="">All branches</option>
                      {branches.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.name}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <span className="text-xs text-neutral-400 w-40">{branches.find((b) => b.id === s.branchId)?.name ?? "All branches"}</span>
                  ))}

                {can && (
                  <>
                    {s.pendingInvite && (
                      <button
                        type="button"
                        className="text-xs font-bold text-[#F29F05] hover:underline disabled:opacity-50"
                        disabled={busy}
                        onClick={() => run(() => resendStaffInviteAction(s.id), (r) => (r.emailed ? "Invite sent again" : "Couldn't email it. Copy the link below."))}
                      >
                        Resend invite
                      </button>
                    )}
                    <label className="flex items-center gap-2 text-xs text-neutral-300">
                      <input
                        type="checkbox"
                        checked={s.isActive}
                        disabled={busy}
                        onChange={(e) => run(() => setStaffActiveAction(s.id, e.target.checked), () => (e.target.checked ? "Switched on" : "Switched off. They can no longer sign in."))}
                      />
                      Active
                    </label>
                  </>
                )}
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
};
