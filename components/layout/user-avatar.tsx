import { getSession } from "@/lib/data";
import { ROLE_LABEL } from "@/lib/balance";

/** Avatar (inicial) del usuario de la sesión, en la barra superior. */
export async function UserAvatar() {
  const { role, email } = await getSession();
  return (
    <span
      title={`${ROLE_LABEL[role]} · ${email}`}
      className="grid size-9 place-items-center rounded-full bg-track text-sm font-extrabold text-foreground"
    >
      {ROLE_LABEL[role].charAt(0)}
    </span>
  );
}

export function UserAvatarFallback() {
  return <span aria-hidden className="block size-9 rounded-full bg-track" />;
}
