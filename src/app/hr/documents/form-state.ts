export interface UploadFormState {
  status: "idle" | "error";
  message?: string;
  /** What HR typed, kept after an error. */
  values?: { title: string; language: string };
}

export const initialUploadFormState: UploadFormState = { status: "idle" };
