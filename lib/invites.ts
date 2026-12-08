import { clerkClient } from '@clerk/nextjs/server';
import { headers } from 'next/headers';

// Invitations are sent by Clerk, not by Aptus. Clerk emails the person an
// "Accept invitation" button. Clicking it opens our /sign-up page with a
// one-time ticket, so their email is verified automatically. On their first
// sign-in, lib/auth.ts links their Clerk account to their Employee row, and
// from then on they count as having accepted.

// Where the Accept button should land: this app's own /sign-up page.
async function signUpUrl() {
  const fromEnv = process.env.NEXT_PUBLIC_APP_URL?.replace(/\/$/, '');
  if (fromEnv) return `${fromEnv}/sign-up`;

  const h = await headers();
  const host = h.get('x-forwarded-host') ?? h.get('host') ?? 'localhost:3000';
  const proto = h.get('x-forwarded-proto') ?? (host.startsWith('localhost') ? 'http' : 'https');
  return `${proto}://${host}/sign-up`;
}

// Turns Clerk's error into something a manager can act on.
function clerkMessage(err: unknown): string {
  const first = (err as { errors?: { code?: string; longMessage?: string; message?: string }[] })?.errors?.[0];
  if (first?.code === 'form_identifier_exists' || first?.code === 'duplicate_record') {
    return 'This email already has an Aptus account, so no invite is needed. They can just sign in.';
  }
  return first?.longMessage || first?.message || (err instanceof Error ? err.message : 'Clerk could not send the invite.');
}

export async function sendClerkInvite(email: string): Promise<{ ok: true; invitationId: string } | { ok: false; error: string }> {
  try {
    const client = await clerkClient();
    const invitation = await client.invitations.createInvitation({
      emailAddress: email,
      redirectUrl: await signUpUrl(),
      notify: true, // Clerk sends the email
      ignoreExisting: true, // allow "Resend" while an older invite is still open
    });
    return { ok: true, invitationId: invitation.id };
  } catch (err) {
    return { ok: false, error: clerkMessage(err) };
  }
}

// Cancels an invite that has not been accepted yet. Errors are ignored: the
// invite may already be accepted, expired or revoked, which is fine.
export async function revokeClerkInvite(invitationId: string | null | undefined) {
  if (!invitationId) return;
  try {
    const client = await clerkClient();
    await client.invitations.revokeInvitation(invitationId);
  } catch {
    // nothing to undo
  }
}
