/**
 * Seed script v1.1 — creates 2 branches, staff, plans, 24 demo members,
 * 2 portal member accounts, trainer assignments, workout plans, sessions,
 * measurements, and member requests.
 *
 *   npm run seed
 *
 * Logins:
 *   Owner:        owner@kingsgym.et    / Owner@123
 *   Receptionist: recep1@kingsgym.et   / Staff@123   (Bole G1)
 *                 recep2@kingsgym.et   / Staff@123   (Piassa G2)
 *   Trainer:      trainer1@kingsgym.et / Trainer@123 (G1)
 *                 trainer2@kingsgym.et / Trainer@123 (G2)
 *   Member:       member1@kingsgym.et  / Member@123  (G1 — active, has workout plan)
 *                 member2@kingsgym.et  / Member@123  (G1 — expiring soon)
 */
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const connectDB = require('../db');
const {
  Branch, User, Member, Plan, Subscription, Counter, Payment, Attendance,
  Notification, AuditLog, Freeze, TrainerAssignment, Session, Exercise,
  WorkoutPlan, PlanDay, PlanExercise, MemberPlan, Measurement, MemberRequest,
} = require('../models');
const { today, addDays, endAfterMonths } = require('../utils/dates');
const { toDecimal } = require('../utils/money');

async function main() {
  await connectDB();
  console.log('Clearing existing data...');
  await Promise.all([
    Branch.deleteMany({}), User.deleteMany({}), Member.deleteMany({}), Plan.deleteMany({}),
    Subscription.deleteMany({}), Freeze.deleteMany({}), Payment.deleteMany({}),
    Attendance.deleteMany({}), Notification.deleteMany({}), AuditLog.deleteMany({}),
    Counter.deleteMany({}), TrainerAssignment.deleteMany({}), Session.deleteMany({}),
    Exercise.deleteMany({}), WorkoutPlan.deleteMany({}), PlanDay.deleteMany({}),
    PlanExercise.deleteMany({}), MemberPlan.deleteMany({}),
    Measurement.deleteMany({}), MemberRequest.deleteMany({}),
  ]);

  // ── Branches ────────────────────────────────────────────────────────────────
  console.log('Creating branches...');
  const g1 = await Branch.create({
    name: 'Kings Gym — Bole', code: 'G1', address: 'Bole, Addis Ababa', phone: '0911000001',
    settings: {
      gymName: 'Kings Gym',
      receiptFooter: 'Thank you. Please keep this receipt.',
      expiringSoonDays: 7, freezeMinDays: 7, freezeMaxDays: 30,
      receptionistMaxDiscountPct: 10, sessionTimeoutMinutes: 30,
      checkinRepeatMinutes: 5, memberSessionTimeoutMinutes: 1440,
      lateCancelHours: 12, noShowConsumesCredit: true,
      packageExpiringSoonDays: 7, lowCreditThreshold: 2,
      requireActiveMembershipForSessions: true, allowSessionsWithoutPackage: true,
      workoutLogBackfillDays: 2,
    },
  });
  const g2 = await Branch.create({
    name: 'Kings Gym — Piassa', code: 'G2', address: 'Piassa, Addis Ababa', phone: '0911000002',
    settings: { gymName: 'Kings Gym', receiptFooter: 'Thank you. Please keep this receipt.' },
  });

  // ── Staff users ──────────────────────────────────────────────────────────────
  console.log('Creating staff...');
  const hash = (p) => bcrypt.hashSync(p, 10);
  const owner    = await User.create({ name: 'Owner', email: 'owner@kingsgym.et', phone: '0911111100', passwordHash: hash('Owner@123'), role: 'owner' });
  const recep1   = await User.create({ name: 'Sara (Receptionist G1)', email: 'recep1@kingsgym.et', phone: '0911111101', passwordHash: hash('Staff@123'), role: 'receptionist', branchId: g1._id });
  const recep2   = await User.create({ name: 'Mulu (Receptionist G2)', email: 'recep2@kingsgym.et', phone: '0911111102', passwordHash: hash('Staff@123'), role: 'receptionist', branchId: g2._id });
  const trainer1 = await User.create({ name: 'Dawit (Trainer G1)', email: 'trainer1@kingsgym.et', phone: '0911111103', passwordHash: hash('Trainer@123'), role: 'trainer', branchId: g1._id });
  await             User.create({ name: 'Hanna (Trainer G2)', email: 'trainer2@kingsgym.et', phone: '0911111104', passwordHash: hash('Trainer@123'), role: 'trainer', branchId: g2._id });

  // ── Plans ────────────────────────────────────────────────────────────────────
  console.log('Creating plans...');
  const planDefs = [
    { name: 'Monthly', durationMonths: 1, price: 1000 },
    { name: '3 Months', durationMonths: 3, price: 2700 },
    { name: 'Yearly', durationMonths: 12, price: 9600 },
  ];
  const plansByBranch = {};
  for (const b of [g1, g2]) {
    plansByBranch[b.code] = [];
    for (const p of planDefs) {
      plansByBranch[b.code].push(await Plan.create({ branchId: b._id, ...p, price: toDecimal(p.price) }));
    }
  }

  // ── Members ──────────────────────────────────────────────────────────────────
  console.log('Creating members + subscriptions...');
  const names = [
    'Abebe Kebede', 'Tigist Alemu', 'Dawit Haile', 'Selam Girma', 'Yonas Tesfaye',
    'Hirut Bekele', 'Mikias Tadesse', 'Genet Wolde', 'Kalkidan Assefa', 'Biruk Mulugeta',
    'Liya Girmay', 'Samuel Ayele', 'Meron Fikru', 'Eyob Desta', 'Rahel Nigussie',
    'Fikadu Lemma', 'Bethlehem Solomon', 'Girma Chala', 'Astedenehet Abebe', 'Nahom Zerihun',
    'Mekdes Urbay', 'Tewodros Kassa', 'Lensa Bulcha', 'Oliyad Kebede',
  ];
  const states = ['active', 'expiring_soon', 'expired', 'frozen', 'scheduled_renewal'];
  const todayD = today();
  const planPrice = { Monthly: 1000, '3 Months': 2700, Yearly: 9600 };
  const createdMembers = [];

  for (let i = 0; i < names.length; i++) {
    const branch = i % 2 === 0 ? g1 : g2;
    const seq = await Counter.next(`member:${branch._id}`);
    const memberCode = `${branch.code}-${String(seq).padStart(6, '0')}`;
    const state = states[i % states.length];
    const plan = plansByBranch[branch.code][i % 3];
    const member = await Member.create({
      branchId: branch._id, memberCode, fullName: names[i],
      phone: `09${String(20000000 + i * 37).slice(0, 8)}`,
      idNumber: `ID${100000 + i}`,
      joinDate: addDays(todayD, -(30 + i * 3)),
    });
    createdMembers.push({ member, branch, state });

    let start;
    if (state === 'active')            start = addDays(todayD, -10);
    else if (state === 'expiring_soon') start = addDays(todayD, -25);
    else if (state === 'expired')       start = addDays(todayD, -70);
    else if (state === 'frozen')        start = addDays(todayD, -20);
    else                                start = addDays(todayD, -10);

    const end = endAfterMonths(start, plan.durationMonths);
    const sub = await Subscription.create({
      branchId: branch._id, memberId: member._id, planId: plan._id, planName: plan.name,
      durationMonths: plan.durationMonths, startDate: start, endDate: end,
      listPrice: plan.price, finalPrice: plan.price,
      soldBy: branch.code === 'G1' ? recep1._id : recep2._id,
      status: 'active',
    });

    if (planPrice[plan.name] > 0) {
      const rSeq = await Counter.next(`receipt:${branch._id}:${new Date().getFullYear()}`);
      await Payment.create({
        branchId: branch._id,
        receiptNo: `R-${branch.code}-${new Date().getFullYear()}-${String(rSeq).padStart(6, '0')}`,
        memberId: member._id, subscriptionId: sub._id,
        amount: plan.price, method: i % 3 === 0 ? 'transfer' : 'cash',
        transferReference: i % 3 === 0 ? `TB${100000 + i}` : '',
        transferChannel: i % 3 === 0 ? 'Telebirr' : '',
        verificationStatus: i % 3 === 0 ? 'pending' : 'not_required',
        receivedBy: branch.code === 'G1' ? recep1._id : recep2._id,
        receivedByName: branch.code === 'G1' ? recep1.name : recep2.name,
        paidAt: new Date(start.getTime() + 9 * 3600000),
      });
    }

    if (state === 'frozen') {
      await Freeze.create({
        branchId: branch._id, subscriptionId: sub._id, memberId: member._id,
        startDate: addDays(todayD, -2), plannedEndDate: addDays(todayD, 12),
        reason: 'Travel', createdBy: owner._id,
      });
      sub.status = 'frozen'; await sub.save();
    }
    if (state === 'scheduled_renewal') {
      const rStart = addDays(end, 1);
      const rPlan = plansByBranch[branch.code][0];
      await Subscription.create({
        branchId: branch._id, memberId: member._id, planId: rPlan._id, planName: rPlan.name,
        durationMonths: rPlan.durationMonths, startDate: rStart,
        endDate: endAfterMonths(rStart, rPlan.durationMonths),
        listPrice: rPlan.price, finalPrice: rPlan.price, soldBy: recep1._id, status: 'scheduled',
      });
    }
    if (i < 8 && (state === 'active' || state === 'expiring_soon')) {
      await Attendance.create({
        branchId: branch._id, memberId: member._id, memberCode,
        staffId: branch.code === 'G1' ? recep1._id : recep2._id,
        result: 'allowed', scannedAt: new Date(Date.now() - (i + 1) * 3600000), businessDate: todayD,
      });
    }
  }

  // ── Refresh member statuses ──────────────────────────────────────────────────
  console.log('Refreshing member statuses...');
  const { refreshMember } = require('../services/subscription');
  const allMembers = await Member.find().select('_id');
  for (const mm of allMembers) await refreshMember(mm._id);

  // ── Portal accounts for first 2 G1 members ──────────────────────────────────
  console.log('Creating portal accounts...');
  const g1Members = createdMembers.filter(({ branch }) => branch.code === 'G1');
  const portalMember1 = g1Members[0].member; // active
  const portalMember2 = g1Members[1].member; // expiring_soon

  const portalUser1 = await User.create({
    name: portalMember1.fullName, phone: portalMember1.phone,
    email: 'member1@kingsgym.et',
    passwordHash: hash('Member@123'),
    role: 'member', branchId: g1._id,
    memberId: portalMember1._id, active: true,
  });
  const portalUser2 = await User.create({
    name: portalMember2.fullName, phone: portalMember2.phone,
    email: 'member2@kingsgym.et',
    passwordHash: hash('Member@123'),
    role: 'member', branchId: g1._id,
    memberId: portalMember2._id, active: true,
  });

  await Member.updateOne({ _id: portalMember1._id }, { $set: { portalEnabled: true, portalActivatedAt: new Date() } });
  await Member.updateOne({ _id: portalMember2._id }, { $set: { portalEnabled: true, portalActivatedAt: new Date() } });

  // ── Trainer assignments ──────────────────────────────────────────────────────
  console.log('Creating trainer assignments...');
  await TrainerAssignment.create({
    trainerId: trainer1._id, memberId: portalMember1._id,
    branchId: g1._id, startDate: addDays(todayD, -30), status: 'active',
  });
  await TrainerAssignment.create({
    trainerId: trainer1._id, memberId: portalMember2._id,
    branchId: g1._id, startDate: addDays(todayD, -15), status: 'active',
  });

  // ── Exercise library ─────────────────────────────────────────────────────────
  console.log('Creating exercise library...');
  const exercises = await Exercise.insertMany([
    { name: 'Bench Press', category: 'strength', primaryMuscle: 'Chest', equipment: 'barbell', difficulty: 'intermediate', isGlobal: true, createdBy: trainer1._id },
    { name: 'Squat', category: 'strength', primaryMuscle: 'Quads', equipment: 'barbell', difficulty: 'intermediate', isGlobal: true, createdBy: trainer1._id },
    { name: 'Deadlift', category: 'strength', primaryMuscle: 'Back', equipment: 'barbell', difficulty: 'advanced', isGlobal: true, createdBy: trainer1._id },
    { name: 'Pull-up', category: 'strength', primaryMuscle: 'Back', equipment: 'bodyweight', difficulty: 'intermediate', isGlobal: true, createdBy: trainer1._id },
    { name: 'Overhead Press', category: 'strength', primaryMuscle: 'Shoulders', equipment: 'barbell', difficulty: 'intermediate', isGlobal: true, createdBy: trainer1._id },
    { name: 'Running', category: 'cardio', primaryMuscle: 'Legs', equipment: 'none', difficulty: 'beginner', isGlobal: true, createdBy: trainer1._id },
    { name: 'Plank', category: 'strength', primaryMuscle: 'Core', equipment: 'bodyweight', difficulty: 'beginner', isGlobal: true, createdBy: trainer1._id },
    { name: 'Dumbbell Row', category: 'strength', primaryMuscle: 'Back', equipment: 'dumbbell', difficulty: 'beginner', isGlobal: true, createdBy: trainer1._id },
  ]);

  // ── Workout plan + assign to portal member 1 ────────────────────────────────
  console.log('Creating workout plan...');
  const plan = await WorkoutPlan.create({
    trainerId: trainer1._id, branchId: g1._id,
    name: '4-Week Strength Starter', goal: 'muscle_gain',
    level: 'beginner', durationWeeks: 4, daysPerWeek: 3,
    description: 'Full body strength program for beginners.',
    isTemplate: false,
  });

  const days = [
    { dayNumber: 1, title: 'Push Day', exercises: [exercises[0], exercises[4], exercises[6]] },
    { dayNumber: 2, title: 'Pull Day', exercises: [exercises[3], exercises[7], exercises[2]] },
    { dayNumber: 3, title: 'Leg Day', exercises: [exercises[1], exercises[5], exercises[6]] },
  ];

  const snapshot = {
    name: plan.name, goal: plan.goal, level: plan.level,
    durationWeeks: plan.durationWeeks, daysPerWeek: plan.daysPerWeek,
    description: plan.description,
    days: days.map((d, di) => ({
      dayNumber: d.dayNumber, title: d.title, isRest: false, notes: '',
      exercises: d.exercises.map((ex, ei) => ({
        exerciseId: ex._id, exerciseName: ex.name, mediaUrl: ex.mediaUrl || '',
        orderIndex: ei, groupId: '', sets: 3, reps: '8-12', restSeconds: 90,
        weight: '', tempo: '', notes: '',
      })),
    })),
  };

  for (const d of days) {
    const planDay = await PlanDay.create({ planId: plan._id, dayNumber: d.dayNumber, title: d.title });
    for (let ei = 0; ei < d.exercises.length; ei++) {
      await PlanExercise.create({
        planDayId: planDay._id, exerciseId: d.exercises[ei]._id,
        orderIndex: ei, sets: 3, reps: '8-12', restSeconds: 90,
      });
    }
  }

  await MemberPlan.create({
    memberId: portalMember1._id, planId: plan._id, trainerId: trainer1._id,
    startDate: addDays(todayD, -7), status: 'active', snapshot,
  });

  // ── Sessions for trainer1 & portal members ───────────────────────────────────
  console.log('Creating sessions...');
  await Session.create({
    branchId: g1._id, trainerId: trainer1._id, memberId: portalMember1._id,
    type: 'personal', startAt: new Date(Date.now() + 24 * 3600000),
    endAt: new Date(Date.now() + 25 * 3600000), status: 'scheduled',
    location: 'Gym floor',
  });
  await Session.create({
    branchId: g1._id, trainerId: trainer1._id, memberId: portalMember1._id,
    type: 'personal', startAt: addDays(todayD, -3),
    endAt: new Date(addDays(todayD, -3).getTime() + 3600000),
    status: 'completed', location: 'Gym floor',
  });
  await Session.create({
    branchId: g1._id, trainerId: trainer1._id, memberId: portalMember2._id,
    type: 'personal', startAt: new Date(Date.now() + 48 * 3600000),
    endAt: new Date(Date.now() + 49 * 3600000), status: 'scheduled',
  });

  // ── Measurements for portal member 1 ────────────────────────────────────────
  console.log('Creating measurements...');
  for (let w = 0; w < 4; w++) {
    await Measurement.create({
      memberId: portalMember1._id, branchId: g1._id,
      date: addDays(todayD, -(w * 7)),
      weightKg: 78 - w * 0.5, waistCm: 86 - w, chestCm: 95 + w,
      notes: w === 0 ? 'Latest measurement' : '',
      source: w % 2 === 0 ? 'trainer' : 'member',
      recordedBy: w % 2 === 0 ? trainer1._id : portalUser1._id,
    });
  }

  // ── Member requests ──────────────────────────────────────────────────────────
  console.log('Creating member requests...');
  await MemberRequest.create({
    memberId: portalMember2._id, branchId: g1._id,
    type: 'renewal', note: 'I would like to renew for 3 months please.', status: 'pending',
  });
  await MemberRequest.create({
    memberId: portalMember1._id, branchId: g1._id,
    type: 'session', note: 'Can we schedule an extra session on Friday morning?', status: 'pending',
  });

  // ── Summary ──────────────────────────────────────────────────────────────────
  console.log('\nDone. Logins:');
  console.log('  Owner        owner@kingsgym.et    / Owner@123   (all branches)');
  console.log('  Receptionist recep1@kingsgym.et   / Staff@123   (Bole G1)');
  console.log('  Receptionist recep2@kingsgym.et   / Staff@123   (Piassa G2)');
  console.log('  Trainer      trainer1@kingsgym.et / Trainer@123 (G1)');
  console.log('  Trainer      trainer2@kingsgym.et / Trainer@123 (G2)');
  console.log('  Member       member1@kingsgym.et  / Member@123  (portal — active, has workout plan)');
  console.log('  Member       member2@kingsgym.et  / Member@123  (portal — expiring soon, has request)');

  await mongoose.disconnect();
}

main().catch((e) => { console.error(e); process.exit(1); });
