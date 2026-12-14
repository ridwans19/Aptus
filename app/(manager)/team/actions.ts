'use server';

import { assertManager } from '@/lib/auth';

import { prisma } from '@/lib/prisma';
import { sendClerkInvite, revokeClerkInvite } from '@/lib/invites';
import { revalidatePath } from 'next/cache';

const PALETTE = ['#2F6F63', '#C98A3E', '#5B6570', '#C1554B', '#3E7C9B', '#8C6FB5', '#4C8B4C'];

function refreshTeamViews() {
  revalidatePath('/team');
  revalidatePath('/dashboard');
  revalidatePath('/projects');
  revalidatePath('/schedule');
}

type InviteResult = { ok: true } | { ok: false; error: string };

// Adds the person to the team, then has Clerk email them an invitation.
// They only get into Aptus after they press "Accept" in that email.
export async function inviteEmployee(input: { name: string; email: string }): Promise<InviteResult> {
  await assertManager();
  const name = input.name.trim();
  const email = input.email.trim().toLowerCase();
  if (!name || !email) return { ok: false, error: 'Name and email are both required.' };

  const existing = await prisma.employee.findFirst({
    where: { email: { equals: email, mode: 'insensitive' } },
    select: { id: true },
  });
  if (existing) return { ok: false, error: 'Someone with that email is already on the team.' };

  const invite = await sendClerkInvite(email);
  if (!invite.ok) return invite; // nothing saved, so the manager can fix the email and retry

  const count = await prisma.employee.count();
  await prisma.employee.create({
    data: {
      name,
      email,
      title: 'New team member',
      color: PALETTE[count % PALETTE.length],
      invitedAt: new Date(),
      clerkInvitationId: invite.invitationId,
    },
  });

  refreshTeamViews();
  return { ok: true };
}

// Sends (or re-sends) the invite email to someone already on the team who
// has not accepted yet. The previous invite link stops working.
export async function sendInvite(employeeId: string): Promise<InviteResult> {
  await assertManager();
  const emp = await prisma.employee.findUnique({ where: { id: employeeId } });
  if (!emp) return { ok: false, error: 'That person is no longer on the team.' };
  if (emp.clerkId) return { ok: false, error: `${emp.name} has already accepted and can sign in.` };

  await revokeClerkInvite(emp.clerkInvitationId);
  const invite = await sendClerkInvite(emp.email);
  if (!invite.ok) return invite;

  await prisma.employee.update({
    where: { id: employeeId },
    data: { invitedAt: new Date(), clerkInvitationId: invite.invitationId },
  });

  refreshTeamViews();
  return { ok: true };
}

export async function removeEmployee(employeeId: string) {
  const me = await assertManager();
  // Removing your own row would lock you out of the manager side.
  if (me.id === employeeId) throw new Error("You can't remove your own account.");

  // Unassign their tasks first (send them back to the pool) rather than
  // leaving orphaned assignments, then delete the employee record.
  await prisma.task.updateMany({
    where: { employeeId },
    data: { employeeId: null, status: 'UNASSIGNED', scheduledDate: null },
  });

  // If they never accepted, cancel the invite so the email link stops working.
  const removed = await prisma.employee.delete({ where: { id: employeeId } });
  if (!removed.clerkId) await revokeClerkInvite(removed.clerkInvitationId);

  refreshTeamViews();
}

// ---- Skills a person has ----------------------------------------------------

// Adds a skill to a person, or changes their level if they already have it.
// The skill must already be in the catalog (add it there first).
export async function setEmployeeSkill(employeeId: string, skillName: string, level: number) {
  await assertManager();
  const lvl = Math.round(Number(level));
  if (!Number.isFinite(lvl) || lvl < 1 || lvl > 5) throw new Error('Level must be between 1 and 5.');

  const skill = await prisma.skill.findUnique({ where: { name: skillName } });
  if (!skill) throw new Error(`"${skillName}" is not in the skill catalog yet. Add it there first.`);

  const employee = await prisma.employee.findUnique({ where: { id: employeeId }, select: { id: true } });
  if (!employee) throw new Error('That person is no longer on the team.');

  await prisma.employeeSkill.upsert({
    where: { employeeId_skillId: { employeeId, skillId: skill.id } },
    update: { level: lvl },
    create: { employeeId, skillId: skill.id, level: lvl },
  });

  refreshTeamViews();
}

export async function removeEmployeeSkill(employeeId: string, skillName: string) {
  await assertManager();
  const skill = await prisma.skill.findUnique({ where: { name: skillName } });
  if (!skill) return;

  await prisma.employeeSkill.deleteMany({ where: { employeeId, skillId: skill.id } });

  refreshTeamViews();
}

// ---- The skill catalog (all skills that can be picked) ----------------------

export async function addSkill(name: string) {
  await assertManager();
  const trimmed = name.trim();
  if (!trimmed) throw new Error('Skill name cannot be empty.');
  if (trimmed.length > 60) throw new Error('Skill name is too long.');

  await prisma.skill.upsert({
    where: { name: trimmed },
    update: {},
    create: { name: trimmed },
  });

  refreshTeamViews();
}

export async function removeSkill(skillId: string) {
  await assertManager();
  const usageCount = await prisma.taskRequirement.count({ where: { skillId } });
  if (usageCount > 0) {
    throw new Error(
      `Can't remove this skill — it's required by ${usageCount} task${usageCount === 1 ? '' : 's'}. Remove it from those tasks first.`
    );
  }

  // Deleting the skill cascades to remove it from every employee's record
  // (EmployeeSkill has onDelete: Cascade back to Skill).
  await prisma.skill.delete({ where: { id: skillId } });

  refreshTeamViews();
}
