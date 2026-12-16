import { redirect } from "next/navigation";

// The sign-in page sends signed-in users on to their own home (HR or employee portal).
export default function Home() {
  redirect("/login");
}
