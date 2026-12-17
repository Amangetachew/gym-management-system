/**
 * GET /api/trainer/dashboard
 * Summary widgets for the trainer's home screen.
 */
const router = require('express').Router();
const { requireAuth, requireRole } = require('../../middleware/auth');
const {
  TrainerAssignment, Session, Attendance, Member, Subscription, MemberPlan,
} = require('../../models');
const { today, addDays } = require('../../utils/dates');

router.get('/', requireAuth, requireRole('owner', 'trainer'), async (req, res, next) => {
  try {
    const trainerId = req.user._id;
    const now = new Date();
    const dayStart = today();
    const dayEnd = new Date(dayStart.getTime() + 86400000 - 1);
    const weekEnd = new Date(dayStart.getTime() + 7 * 86400000);

    // Members assigned to this trainer
    const assignments = await TrainerAssignment.find({ trainerId, status: 'active' })
      .select('memberId').lean();
    const memberIds = assignments.map((a) => a.memberId);

    // Sessions today
    const todaySessions = await Session.find({
      trainerId,
      startAt: { $gte: dayStart, $lte: dayEnd },
      status: { $ne: 'cancelled' },
    }).populate('memberId', 'fullName photoUrl memberCode').sort({ startAt: 1 }).lean();

    // Upcoming sessions (next 7 days, excluding today)
    const upcomingSessions = await Session.find({
      trainerId,
      startAt: { $gt: dayEnd, $lte: weekEnd },
      status: { $nin: ['cancelled', 'completed'] },
    }).populate('memberId', 'fullName photoUrl').sort({ startAt: 1 }).limit(7).lean();

    // Sessions completed this week
    const weekStart = new Date(dayStart);
    weekStart.setDate(weekStart.getDate() - weekStart.getDay() + 1); // Monday
    const completedThisWeek = await Session.countDocuments({
      trainerId,
      status: 'completed',
      startAt: { $gte: weekStart, $lte: dayEnd },
    });

    // Recent check-ins of assigned members (last 10)
    const recentCheckins = await Attendance.find({
      memberId: { $in: memberIds },
      result: { $in: ['allowed', 'exception'] },
    }).sort({ scannedAt: -1 }).limit(10)
      .populate('memberId', 'fullName photoUrl memberCode').lean();

    // Alerts
    const expiringThreshold = addDays(dayStart, 7);
    const [expiringSoon, noMembership, inactiveCount, plansEndingSoon] = await Promise.all([
      // Memberships expiring within 7 days
      Member.countDocuments({
        _id: { $in: memberIds },
        currentStatus: 'expiring_soon',
      }),
      // Members with no active membership
      Member.countDocuments({
        _id: { $in: memberIds },
        currentStatus: { $in: ['none', 'expired'] },
      }),
      // Members absent 7+ days (no check-in in last 7 days)
      (async () => {
        const sevenDaysAgo = addDays(dayStart, -7);
        const activeRecently = await Attendance.distinct('memberId', {
          memberId: { $in: memberIds },
          scannedAt: { $gte: sevenDaysAgo },
          result: { $in: ['allowed', 'exception'] },
        });
        return memberIds.length - activeRecently.length;
      })(),
      // Assigned plans ending within 7 days
      MemberPlan.countDocuments({
        trainerId,
        status: 'active',
        endDate: { $gte: dayStart, $lte: expiringThreshold },
      }),
    ]);

    res.json({
      totalAssigned: memberIds.length,
      sessionsToday: todaySessions.length,
      completedThisWeek,
      todaySessions,
      upcomingSessions,
      recentCheckins,
      alerts: { expiringSoon, noMembership, inactive: inactiveCount, plansEndingSoon },
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
