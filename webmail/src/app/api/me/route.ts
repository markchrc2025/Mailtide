import { authed, json } from "@/lib/http";
import { isAdminRole, orgOf, roleOf, staffRole } from "@/lib/org";

export const GET = authed(async (user) => {
  const [org, role, staff] = await Promise.all([orgOf(user.email), roleOf(user.email), staffRole(user.email)]);
  return json({
    email: user.email,
    name: user.name ?? null,
    role,
    admin: isAdminRole(role),
    staff,
    personal: !org,
    org: org?.name ?? null,
    plan: org?.plan ?? null,
  });
});
