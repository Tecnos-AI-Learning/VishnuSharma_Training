// Fictional demo people for development. Not real employees.
import type { Language } from "../../src/generated/prisma/enums";

export const demoHrUser = { email: "hr@example.com", name: "Demo HR Admin" };

export interface DemoHire {
  fullName: string;
  email: string;
  nationality: string;
  department: string;
  startDate: string;
  moveInDate: string | null;
  visaType: string;
  prefecture: string;
  municipality: string;
  hasDependents: boolean;
  preferredLanguage: Language;
}

export const demoHires: DemoHire[] = [
  {
    fullName: "Ana Souza",
    email: "ana.souza@example.com",
    nationality: "Brazil",
    department: "Engineering",
    startDate: "2027-01-05",
    moveInDate: "2026-12-28",
    visaType: "Engineer/Specialist in Humanities/International Services",
    prefecture: "Tokyo",
    municipality: "Shinjuku-ku",
    hasDependents: false,
    preferredLanguage: "en",
  },
  {
    fullName: "Minh Tran",
    email: "minh.tran@example.com",
    nationality: "Vietnam",
    department: "Sales",
    startDate: "2027-02-01",
    moveInDate: null,
    visaType: "Engineer/Specialist in Humanities/International Services",
    prefecture: "Osaka",
    municipality: "Kita-ku, Osaka-shi",
    hasDependents: true,
    preferredLanguage: "ja",
  },
];
