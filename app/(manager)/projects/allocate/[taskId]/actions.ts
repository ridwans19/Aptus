'use server';

import { prisma } from '@/lib/prisma';
import { assertManager } from '@/lib/auth';
import { revalidatePath } from 'next/cache';

// Same 8h working day used when tasks are created.
const HOURS_PER_DAY = 8;

// This file is about SAVING the manager's choice. The ranking itself is done in
// lib/allocation.ts, here we only write the result to the database.
//
// Here we are writing the code that assigns (or reassigns) an existing task to one person. The manager can pick
// anyone, including someone who doesn't fully match the skills: the ranking
// page warns about that, but the final call is theirs.
export async function allocateTask(taskId: string, employeeId: string) {
  // Security: only a manager is allowed to run this action.
  await assertManager();

  // Check the task and the person still exist (they could have been deleted).
  const task = await prisma.task.findUnique({ where: { id: taskId }, select: { id: true, estimatedHours: true } });
  if (!task) throw new Error('That task no longer exists.');

  const employee = await prisma.employee.findUnique({ where: { id: employeeId }, select: { id: true } });
  if (!employee) throw new Error('That person is no longer on the team.');

  // Save the assignment: link the person, mark the task ASSIGNED, start today,
  // and spread the hours over working days (8h per day, between 1 and 5 days).
  await prisma.task.update({
    where: { id: taskId },
    data: {
      employeeId,
      status: 'ASSIGNED',
      scheduledDate: new Date(),
      duration: Math.min(5, Math.max(1, Math.ceil(task.estimatedHours / HOURS_PER_DAY))),
    },
  });

  // Refresh the other pages so they show the new assignment straight away.
  revalidatePath('/projects');
  revalidatePath('/dashboard');
  revalidatePath('/schedule');
  revalidatePath('/team');
}
