// =============================================================================
// SMART ALLOCATION - this file is the "brain" of Aptus.
// Here we are writing the code that scores every employee for a task and
// ranks them from best to worst fit. No database calls here, it only does maths
// on the data it is given (which makes it easy to test and to explain).
//
// Each person gets 3 sub-scores (each out of 100):
//   1. skill match     - do they have the skills the task needs, at what level?
//   2. availability    - do they have enough free hours this week?
//   3. workload balance - are they less busy than their colleagues?
// These are combined with weights into one overall score.
// See dissertation Section 4 (AHP weight derivation).
// =============================================================================

// ---- SECTION 1: the weights ------------------------------------------------
// This section is about how important each sub-score is. They add up to 1.
// Skill match counts the most. These are still placeholders until the AHP
// pairwise comparisons from the stakeholders give the real values.
export const WEIGHT_SKILL_MATCH = 0.65;
export const WEIGHT_AVAILABILITY = 0.25;
export const WEIGHT_WORKLOAD_BALANCE = 0.1;

// ---- SECTION 2: the types --------------------------------------------------
// These describe the shape of the data going in and coming out.

// One employee we can choose from. `skills` looks like { React: 4, SQL: 2 }
// (skill name -> level from 1 to 5).
export type Candidate = {
  id: string;
  name: string;
  title: string;
  init: string;
  color: string;
  capacity: number; // hours they can work per week
  skills: Record<string, number>;
};

// One skill a task asks for. `mandatory` = "required" in the task form.
export type TaskRequirement = { skill: string; level: number; mandatory: boolean };

// One line of the result: a person and how well they fit the task.
export type ResultRow = {
  emp: Candidate;
  overall: number; // final score out of 100
  missingMandatory: { skill: string }[]; // required skills they don't have at all
  // True when the person has every listed skill at (or above) the requested level.
  meetsAll: boolean;
  explain: string; // sentence shown to the manager to justify the score
};

// ---- SECTION 3: the main function ------------------------------------------
// This function takes everyone, the task's needs and the hours already booked,
// then returns two lists: people who can do it (eligible) and people who are
// missing a required skill (ineligible). Both lists are sorted best-first.
//   weekHours = hours each person is already booked for this week.
export function rankCandidates(
  employees: Candidate[],
  requirements: TaskRequirement[],
  hours: number,
  weekHours: Record<string, number>
): { eligible: ResultRow[]; ineligible: ResultRow[] } {
  // Never let hours be 0 or negative, because we divide by it later.
  const safeHours = Math.max(1, hours);

  // We go through every employee one by one and build a ResultRow for each.
  const rows: ResultRow[] = employees.map((emp) => {
    // Step A: find the required skills this person doesn't have at all.
    // Note: only having the skill matters here, not the level. The level only
    // changes the score below, it does not block the person.
    const missingMandatory = requirements.filter((r) => r.mandatory && !emp.skills[r.skill]);

    // Step B: SKILL SCORE. This part scores each requested skill separately.
    const perSkill = requirements.map((r) => {
      const lvl = emp.skills[r.skill];
      let sc: number;
      if (lvl === undefined) sc = 15; // doesn't have the skill -> very low
      else if (lvl >= r.level) sc = Math.min(98, 82 + (lvl - r.level) * 6); // meets level, extra levels give a small bonus
      else sc = 40 + lvl * 6; // has it but too low -> in the middle, higher level = closer
      return { skill: r.skill, level: r.level, has: lvl, score: sc };
    });

    // The skill score is the average of the per-skill scores.
    // A task with no listed skills can't tell candidates apart on skill, so
    // everyone gets 100 and the other two scores decide.
    const skillScore = perSkill.length
      ? Math.round(perSkill.reduce((a, b) => a + b.score, 0) / perSkill.length)
      : 100;

    // Step C: AVAILABILITY SCORE. How many free hours do they have this week
    // compared to the hours the task needs?
    // Example: 20h free for a 10h task -> ratio 2 -> 140 -> capped at 100.
    // Free hours equal to the task hours gives 70.
    const used = weekHours[emp.id] || 0;
    const remaining = emp.capacity - used;
    const availScore = Math.max(0, Math.min(100, Math.round((remaining / safeHours) * 70)));

    // Step D: WORKLOAD BALANCE SCORE. The less of their capacity is already
    // used, the higher the score, so work is spread out fairly.
    const balanceScore = Math.max(0, 100 - Math.round((used / emp.capacity) * 100));

    // Step E: OVERALL SCORE. Weighted sum of the three scores.
    // overall = skill x 0.65 + availability x 0.25 + balance x 0.10
    const overall = Math.round(
      skillScore * WEIGHT_SKILL_MATCH + availScore * WEIGHT_AVAILABILITY + balanceScore * WEIGHT_WORKLOAD_BALANCE
    );

    // Step F: EXPLANATION. This section builds the sentence shown on screen,
    // so the manager can see WHY someone got their score (not a black box).
    // We sort the skills into 3 groups: strong, too low, and missing.
    const strong = perSkill.filter((p) => p.has !== undefined && p.has >= p.level).map((p) => p.skill);
    const weak = perSkill
      .filter((p) => p.has !== undefined && p.has < p.level)
      .map((p) => p.skill + ' (has L' + p.has + ', needs L' + p.level + ')');
    const missing = perSkill.filter((p) => p.has === undefined).map((p) => p.skill);

    let explain = '';
    if (strong.length) explain += 'Meets or exceeds the required level in ' + strong.join(', ') + '. ';
    if (weak.length) explain += 'Below the requested level in ' + weak.join(', ') + '. ';
    if (missing.length) explain += 'No recorded experience in ' + missing.join(', ') + '. ';
    explain +=
      remaining >= safeHours
        ? 'Has ' + remaining + 'h free this week, enough to cover the ' + safeHours + 'h estimate.'
        : 'Only ' + remaining + 'h free this week against a ' + safeHours + 'h estimate - would run over capacity.';

    // "Full match" = has every skill at the requested level or higher.
    // The page uses this to show the Full match / Partial match label.
    const meetsAll = perSkill.every((p) => p.has !== undefined && p.has >= p.level);

    return { emp, overall, missingMandatory, meetsAll, explain };
  });

  // ---- SECTION 4: sorting ----------------------------------------------------
  // Here we split people into the two groups and sort each one by highest score
  // first. The manager can still pick someone from the "ineligible" list
  // (the page just warns them), so nobody is ever fully blocked.
  const eligible = rows.filter((r) => r.missingMandatory.length === 0).sort((a, b) => b.overall - a.overall);
  const ineligible = rows.filter((r) => r.missingMandatory.length > 0).sort((a, b) => b.overall - a.overall);
  return { eligible, ineligible };
}
