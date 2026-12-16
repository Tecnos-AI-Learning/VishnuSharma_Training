"use server";
// Server actions for company documents. Each starts with requireHr() (enforced by
// tests/lib/access-guard.test.ts) because any POST request can reach them.
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireHr } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { UnreadableDocumentError } from "@/lib/documents/extract";
import { createDocument, deleteDocument, replaceDocument, type UploadInput } from "@/lib/documents/store";
import { NotFoundError } from "@/lib/employees";
import type { UploadFormState } from "./form-state";

const Id = z.string().min(1).max(64);
const Language = z.enum(["auto", "en", "ja"]).catch("auto");

type Values = NonNullable<UploadFormState["values"]>;

/** The upload fields, plus the file's bytes if a file was chosen. */
async function readForm(formData: FormData, uploadedById: string): Promise<{ input?: UploadInput; values: Values }> {
  const title = String(formData.get("title") ?? "");
  const language = Language.parse(formData.get("language"));
  const values = { title, language };
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0 || !file.name) return { values };
  const bytes = new Uint8Array(await file.arrayBuffer());
  return { values, input: { filename: file.name, bytes, title, language, uploadedById } };
}

function failure(err: unknown, values: Values): UploadFormState {
  if (err instanceof UnreadableDocumentError) return { status: "error", message: err.message, values };
  if (err instanceof NotFoundError) return { status: "error", message: "This document has been deleted.", values };
  console.error("Document upload failed:", err);
  return { status: "error", message: "Something went wrong while reading the file. Please try again.", values };
}

export async function uploadDocumentAction(_prev: UploadFormState, formData: FormData): Promise<UploadFormState> {
  const user = await requireHr();
  const { input, values } = await readForm(formData, user.id);
  if (!input) return { status: "error", message: "Choose a file to upload.", values };
  let id: string;
  try {
    id = (await createDocument(getDb(), input)).id;
  } catch (err) {
    return failure(err, values);
  }
  redirect(`/hr/documents/${id}?saved=uploaded`);
}

export async function replaceDocumentAction(id: string, _prev: UploadFormState, formData: FormData): Promise<UploadFormState> {
  const user = await requireHr();
  const documentId = Id.parse(id);
  const { input, values } = await readForm(formData, user.id);
  if (!input) return { status: "error", message: "Choose the new version of the file.", values };
  try {
    await replaceDocument(getDb(), documentId, input);
  } catch (err) {
    return failure(err, values);
  }
  redirect(`/hr/documents/${documentId}?saved=replaced`);
}

export async function deleteDocumentAction(id: string): Promise<void> {
  await requireHr();
  try {
    await deleteDocument(getDb(), Id.parse(id));
  } catch (err) {
    // Already gone (e.g. deleted in another tab): the outcome is the same.
    if (!(err instanceof NotFoundError)) throw err;
  }
  redirect("/hr/documents?saved=deleted");
}
