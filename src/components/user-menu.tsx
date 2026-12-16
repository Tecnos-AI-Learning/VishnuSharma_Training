// Top-right profile menu for the HR and employee headers. It also enforces the role for every page
// under the layout (pages that read data check again themselves).
import { requireEmployee, requireHr } from "@/lib/auth";
import { portalText } from "@/lib/portal-text";
import { signOutAction } from "@/app/(auth)/actions";
import { ProfileMenu } from "@/components/profile-menu";

export async function UserMenu({ role }: { role: "HR" | "EMPLOYEE" }) {
  if (role === "HR") {
    const user = await requireHr();
    return (
      <ProfileMenu
        name={user.name}
        email={user.email}
        roleLabel="HR"
        menuLabel="Profile"
        signOutLabel="Sign out"
        signOut={signOutAction}
      />
    );
  }
  const user = await requireEmployee();
  const t = portalText(user.locale);
  return (
    <ProfileMenu
      name={user.name}
      email={user.email}
      roleLabel={t.roleEmployee}
      menuLabel={t.profile}
      signOutLabel={t.signOut}
      signOut={signOutAction}
    />
  );
}
