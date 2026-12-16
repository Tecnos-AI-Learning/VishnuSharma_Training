"use client";
// Upload (or replace) a company document. The server reads the file; errors come back via useActionState.
import { useActionState, useState } from "react";
import type { UploadFormState } from "@/app/hr/documents/form-state";
import { initialUploadFormState } from "@/app/hr/documents/form-state";

type Action = (prev: UploadFormState, formData: FormData) => Promise<UploadFormState>;

const MAX_BYTES = 10 * 1024 * 1024;
const ACCEPT = ".pdf,.docx,.md,.markdown,.txt";
const inputClass =
  "mt-1 block w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm shadow-sm focus:border-sky-600 focus:outline-none focus:ring-1 focus:ring-sky-600";

export function DocumentUploadForm({
  action,
  submitLabel,
  titleHint,
  defaultLanguage = "auto",
}: {
  action: Action;
  submitLabel: string;
  titleHint: string;
  defaultLanguage?: string;
}) {
  const [state, formAction, pending] = useActionState(action, initialUploadFormState);
  const [fileError, setFileError] = useState<string | null>(null);
  const message = fileError ?? state.message;

  return (
    <form action={formAction} className="space-y-4" data-testid="document-upload-form">
      {message && (
        <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">
          {message}
        </p>
      )}
      <label className="block text-sm font-medium text-zinc-800">
        File
        <input
          type="file"
          name="file"
          required
          accept={ACCEPT}
          onChange={(e) => {
            const f = e.currentTarget.files?.[0];
            setFileError(f && f.size > MAX_BYTES ? "The file is larger than 10 MB. Split it into smaller files, or upload the Word version." : null);
          }}
          className="mt-1 block w-full text-sm file:mr-3 file:rounded-md file:border-0 file:bg-zinc-100 file:px-3 file:py-2 file:text-sm file:font-medium hover:file:bg-zinc-200"
        />
        <span className="mt-1 block text-xs font-normal text-zinc-500">PDF, Word (.docx), Markdown (.md) or text (.txt), up to 10 MB</span>
      </label>
      <div key={state.values ? JSON.stringify(state.values) : "defaults"} className="grid gap-4 sm:grid-cols-[1fr_12rem]">
        <label className="block text-sm font-medium text-zinc-800">
          Title <span className="font-normal text-zinc-500">(optional)</span>
          <input type="text" name="title" maxLength={200} defaultValue={state.values?.title ?? ""} placeholder={titleHint} className={inputClass} />
        </label>
        <label className="block text-sm font-medium text-zinc-800">
          Language
          <select name="language" defaultValue={state.values?.language ?? defaultLanguage} className={inputClass}>
            <option value="auto">Detect automatically</option>
            <option value="en">English</option>
            <option value="ja">Japanese</option>
          </select>
        </label>
      </div>
      <button
        type="submit"
        disabled={pending || Boolean(fileError)}
        className="rounded-md bg-sky-700 px-4 py-2 text-sm font-semibold text-white hover:bg-sky-800 disabled:opacity-60"
      >
        {pending ? "Reading the file…" : submitLabel}
      </button>
    </form>
  );
}

/** A submit button that asks for confirmation first. */
export function ConfirmButton({ label, confirmText, className }: { label: string; confirmText: string; className?: string }) {
  return (
    <button
      type="submit"
      className={className}
      onClick={(e) => {
        if (!window.confirm(confirmText)) e.preventDefault();
      }}
    >
      {label}
    </button>
  );
}
