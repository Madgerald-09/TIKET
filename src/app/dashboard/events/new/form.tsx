"use client";

import Image from "next/image";
import { type FormEvent, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { submitEventForReview } from "@/app/dashboard/events/actions";

type Organization = { id: string; name: string };
type TicketTypeValue = { name: string; description: string | null; price: number; capacity: number };
type EventValues = {
  eventId: string;
  organizationId: string;
  name: string;
  description: string;
  category: string;
  startsAt: string;
  endsAt: string;
  registrationDeadline: string;
  location: string;
  contactInfo: string;
  terms: string;
  ticketTypes: TicketTypeValue[];
  posterKey: string | null;
  posterContentType: string | null;
  posterUrl: string | null;
  posterFileName: string | null;
  termsFileKey: string | null;
  termsFileUrl: string | null;
  termsFileName: string | null;
};
type TicketDraft = { key: string; name: string; price: string; capacity: string; description: string };
type UploadKind = "poster" | "terms";
type PresignedUpload = { objectKey: string; uploadUrl: string; contentType: string };

const categories = ["Church Trips", "Conferences", "Youth Events", "Retreats", "Religious Celebrations", "Seminars", "Workshops", "Community Events"];
const maxTicketTypes = 10;

function isPresignedUpload(value: unknown): value is PresignedUpload {
  return typeof value === "object" && value !== null
    && "objectKey" in value && typeof value.objectKey === "string"
    && "uploadUrl" in value && typeof value.uploadUrl === "string"
    && "contentType" in value && typeof value.contentType === "string";
}

function responseMessage(value: unknown) {
  if (typeof value === "object" && value !== null && "message" in value && typeof value.message === "string") {
    return value.message;
  }
  return null;
}

async function uploadToR2(file: File, kind: UploadKind, organizationId: string) {
  const response = await fetch("/api/events/uploads", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ organizationId, kind, contentType: file.type, sizeBytes: file.size }),
  });
  const payload: unknown = await response.json().catch(() => null);
  if (!response.ok) throw new Error(responseMessage(payload) || `Could not prepare the ${kind} upload.`);
  if (!isPresignedUpload(payload)) throw new Error("The upload service returned an invalid response.");

  let uploaded: Response;
  try {
    uploaded = await fetch(payload.uploadUrl, {
      method: "PUT",
      headers: { "Content-Type": payload.contentType },
      body: file,
    });
  } catch {
    throw new Error("R2 blocked the upload. Check the bucket CORS rule and try again.");
  }
  if (!uploaded.ok) throw new Error(`R2 could not save the ${kind} file. Check the bucket CORS rule and try again.`);
  return payload.objectKey;
}

function clearFileInput(form: HTMLFormElement, name: string) {
  const input = form.elements.namedItem(name);
  if (input instanceof HTMLInputElement) input.value = "";
}

export default function EventForm({
  organizations,
  initial,
  directUploads,
}: {
  organizations: Organization[];
  initial?: EventValues;
  directUploads: boolean;
}) {
  const [error, setError] = useState("");
  const [busy, startTransition] = useTransition();
  const [ticketTypes, setTicketTypes] = useState<TicketDraft[]>(() => initial?.ticketTypes.length
    ? initial.ticketTypes.map((ticket, index) => ({
      key: `initial-${index}`,
      name: ticket.name,
      price: String(ticket.price),
      capacity: String(ticket.capacity),
      description: ticket.description || "",
    }))
    : [{ key: "initial-0", name: "Regular", price: "", capacity: "", description: "" }]);
  const [posterKey, setPosterKey] = useState(initial?.posterKey || "");
  const [posterContentType, setPosterContentType] = useState(initial?.posterContentType || "");
  const [posterFileName, setPosterFileName] = useState(initial?.posterFileName || "");
  const [termsFileKey, setTermsFileKey] = useState(initial?.termsFileKey || "");
  const [termsFileName, setTermsFileName] = useState(initial?.termsFileName || "");
  const [removePoster, setRemovePoster] = useState(false);
  const [removeTermsFile, setRemoveTermsFile] = useState(false);
  const posterInput = useRef<HTMLInputElement>(null);
  const termsInput = useRef<HTMLInputElement>(null);
  const router = useRouter();
  const totalCapacity = ticketTypes.reduce((sum, ticket) => sum + (Number(ticket.capacity) || 0), 0);

  function updateTicket(index: number, field: keyof Omit<TicketDraft, "key">, value: string) {
    setTicketTypes(current => current.map((ticket, ticketIndex) => ticketIndex === index ? { ...ticket, [field]: value } : ticket));
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const formData = new FormData(form);
    setError("");

    startTransition(async () => {
      try {
        if (directUploads) {
          const poster = formData.get("poster");
          if (poster instanceof File && poster.size > 0) {
            const key = await uploadToR2(poster, "poster", String(formData.get("organizationId") || ""));
            formData.set("posterKey", key);
            formData.set("posterContentType", poster.type);
            formData.set("removePoster", "");
            formData.delete("poster");
            setPosterKey(key);
            setPosterContentType(poster.type);
            setPosterFileName(poster.name);
            setRemovePoster(false);
            clearFileInput(form, "poster");
          } else {
            formData.delete("poster");
          }

          const termsFile = formData.get("termsFile");
          if (termsFile instanceof File && termsFile.size > 0) {
            const key = await uploadToR2(termsFile, "terms", String(formData.get("organizationId") || ""));
            formData.set("termsFileKey", key);
            formData.set("termsFileName", termsFile.name);
            formData.set("removeTermsFile", "");
            formData.delete("termsFile");
            setTermsFileKey(key);
            setTermsFileName(termsFile.name);
            setRemoveTermsFile(false);
            clearFileInput(form, "termsFile");
          } else {
            formData.delete("termsFile");
          }
        }

        const result = await submitEventForReview(formData);
        if (!result.ok) {
          setError(result.message);
          return;
        }
        router.replace("/dashboard");
        router.refresh();
      } catch (caught) {
        setError(caught instanceof Error ? caught.message : "The event could not be submitted. Try again.");
      }
    });
  }

  return (
    <form onSubmit={submit} className="mt-6 space-y-5 rounded-xl border border-[var(--line)] bg-white p-5 md:p-7">
      {initial?.eventId && <input type="hidden" name="eventId" value={initial.eventId} />}
      <label className="block text-sm font-semibold">Organization
        <select name="organizationId" required defaultValue={initial?.organizationId || organizations[0]?.id} className="mt-1.5 h-11 w-full rounded-lg border border-[#dce2dc] bg-white px-3">
          {organizations.map(organization => <option key={organization.id} value={organization.id}>{organization.name}</option>)}
        </select>
      </label>
      <Field name="name" label="Event name" required minLength={4} maxLength={140} defaultValue={initial?.name} />
      <label className="block text-sm font-semibold">Description
        <textarea name="description" required minLength={20} maxLength={10000} rows={5} defaultValue={initial?.description} className="mt-1.5 w-full rounded-lg border border-[#dce2dc] px-3 py-2" />
      </label>

      <section className="space-y-2 rounded-lg border border-[#e6e8e2] p-4">
        <h2 className="text-sm font-semibold">Event poster <span className="font-normal text-[var(--muted)]">(optional)</span></h2>
        <input ref={posterInput} type="file" name="poster" accept="image/jpeg,image/png,image/webp" className="block w-full text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-[#f0f2ed] file:px-3 file:py-2" onChange={() => setRemovePoster(false)} />
        <p className="text-xs text-[var(--muted)]">JPG, PNG, or WebP; maximum 5 MB.</p>
        {posterKey && !removePoster && (
          <div className="flex flex-wrap items-center gap-3">
            {initial?.posterUrl && posterKey === initial.posterKey
              ? <Image src={initial.posterUrl} alt="Current event poster" width={120} height={80} unoptimized className="h-20 w-30 rounded object-cover" />
              : <p className="text-xs text-[var(--forest)]">{posterFileName || "Event poster uploaded and ready."}</p>}
            <button type="button" onClick={() => { setPosterKey(""); setPosterContentType(""); setPosterFileName(""); setRemovePoster(true); if (posterInput.current) posterInput.current.value = ""; }} className="text-xs font-semibold text-[#a64239]">Remove poster</button>
          </div>
        )}
        <input type="hidden" name="posterKey" value={removePoster ? "" : posterKey} />
        <input type="hidden" name="posterContentType" value={removePoster ? "" : posterContentType} />
        <input type="hidden" name="removePoster" value={removePoster ? "true" : ""} />
      </section>

      <label className="block text-sm font-semibold">Category
        <select name="category" defaultValue={initial?.category || categories[0]} className="mt-1.5 h-11 w-full rounded-lg border border-[#dce2dc] bg-white px-3">
          {categories.map(category => <option key={category}>{category}</option>)}
        </select>
      </label>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field name="startsAt" label="Event starts" type="datetime-local" required defaultValue={initial?.startsAt} />
        <Field name="endsAt" label="Event ends (optional)" type="datetime-local" defaultValue={initial?.endsAt} />
        <Field name="registrationDeadline" label="Registration deadline" type="datetime-local" required defaultValue={initial?.registrationDeadline} />
        <Field name="location" label="Location" required minLength={3} maxLength={220} defaultValue={initial?.location} />
      </div>

      <section className="space-y-4 rounded-lg border border-[#e6e8e2] p-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold">Ticket types</h2>
            <p className="mt-1 text-xs text-[var(--muted)]">Set a price, ticket quantity, and optional notes for each type. Total event capacity is calculated from these quantities.</p>
          </div>
          <p className="text-xs font-semibold text-[var(--forest)]">Total capacity: {totalCapacity.toLocaleString()}</p>
        </div>
        {ticketTypes.map((ticket, index) => (
          <article key={ticket.key} className="space-y-3 rounded-lg bg-[#fbfaf7] p-3 sm:p-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-[var(--deep)]">Ticket type {index + 1}</h3>
              {ticketTypes.length > 1 && <button type="button" onClick={() => setTicketTypes(current => current.filter((_, ticketIndex) => ticketIndex !== index))} className="text-xs font-semibold text-[#a64239]">Remove</button>}
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              <Field name="ticketName" label="Ticket name" required minLength={2} maxLength={80} value={ticket.name} onChange={event => updateTicket(index, "name", event.target.value)} />
              <Field name="ticketPrice" label="Price (ETB)" type="number" required min={0} max={100000000} step="0.01" value={ticket.price} onChange={event => updateTicket(index, "price", event.target.value)} />
              <Field name="ticketCapacity" label="Quantity available" type="number" required min={1} max={100000} value={ticket.capacity} onChange={event => updateTicket(index, "capacity", event.target.value)} />
            </div>
            <label className="block text-sm font-semibold">Ticket notes <span className="font-normal text-[var(--muted)]">(optional)</span>
              <textarea name="ticketDescription" maxLength={500} rows={2} value={ticket.description} onChange={event => updateTicket(index, "description", event.target.value)} placeholder="What is included with this ticket?" className="mt-1.5 w-full rounded-lg border border-[#dce2dc] px-3 py-2 text-sm font-normal" />
            </label>
          </article>
        ))}
        <button type="button" disabled={ticketTypes.length >= maxTicketTypes} onClick={() => setTicketTypes(current => [...current, { key: crypto.randomUUID(), name: "", price: "", capacity: "", description: "" }])} className="rounded-lg border border-[var(--forest)] px-4 py-2 text-sm font-semibold text-[var(--forest)] disabled:opacity-50">
          {ticketTypes.length >= maxTicketTypes ? `Maximum ${maxTicketTypes} ticket types` : "＋ Add another ticket type"}
        </button>
        <p className="text-xs text-[var(--muted)]">Use 0 for a free ticket. Maximum {maxTicketTypes} types per event.</p>
      </section>

      <Field name="contactInfo" label="Event contact information" maxLength={250} defaultValue={initial?.contactInfo} />
      <label className="block text-sm font-semibold">Terms and conditions <span className="font-normal text-[var(--muted)]">(optional)</span>
        <textarea name="terms" maxLength={5000} rows={4} defaultValue={initial?.terms} className="mt-1.5 w-full rounded-lg border border-[#dce2dc] px-3 py-2" />
      </label>
      <section className="space-y-2 rounded-lg border border-[#e6e8e2] p-4">
        <h2 className="text-sm font-semibold">Terms PDF <span className="font-normal text-[var(--muted)]">(optional)</span></h2>
        <input ref={termsInput} type="file" name="termsFile" accept="application/pdf,.pdf" className="block w-full text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-[#f0f2ed] file:px-3 file:py-2" onChange={() => setRemoveTermsFile(false)} />
        <p className="text-xs text-[var(--muted)]">PDF only; maximum 10 MB. You can also enter terms above.</p>
        {termsFileKey && !removeTermsFile && (
          <div className="flex flex-wrap items-center gap-3">
            {initial?.termsFileUrl && termsFileKey === initial.termsFileKey
              ? <a href={initial.termsFileUrl} target="_blank" rel="noreferrer" className="text-sm font-semibold text-[var(--forest)]">View {termsFileName || "current terms PDF"} ↗</a>
              : <p className="text-xs text-[var(--forest)]">{termsFileName || "Terms PDF uploaded and ready."}</p>}
            <button type="button" onClick={() => { setTermsFileKey(""); setTermsFileName(""); setRemoveTermsFile(true); if (termsInput.current) termsInput.current.value = ""; }} className="text-xs font-semibold text-[#a64239]">Remove PDF</button>
          </div>
        )}
        <input type="hidden" name="termsFileKey" value={removeTermsFile ? "" : termsFileKey} />
        <input type="hidden" name="termsFileName" value={removeTermsFile ? "" : termsFileName} />
        <input type="hidden" name="removeTermsFile" value={removeTermsFile ? "true" : ""} />
      </section>

      {error && <p role="alert" className="rounded-lg bg-[#fbe8e5] p-3 text-sm text-[#a64239]">{error}</p>}
      <button disabled={busy} className="w-full rounded-lg bg-[var(--forest)] px-4 py-3 font-semibold text-white disabled:opacity-60">
        {busy ? "Uploading files and submitting…" : initial?.eventId ? "Submit changes for approval →" : "Submit for approval →"}
      </button>
    </form>
  );
}

function Field({ name, label, ...props }: React.InputHTMLAttributes<HTMLInputElement> & { name: string; label: string }) {
  return (
    <label className="block text-sm font-semibold">
      {label}
      <input name={name} {...props} className="mt-1.5 h-11 w-full rounded-lg border border-[#dce2dc] px-3 font-normal outline-none focus:border-[var(--forest)]" />
    </label>
  );
}
