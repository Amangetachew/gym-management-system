const mongoose = require('mongoose');

// Global JSON serialisation: Decimal128 -> '1000.00' string (NFR-10 exact
// decimals), no version key, stable _id string.
mongoose.plugin((schema) => {
  schema.set('toJSON', {
    versionKey: false,
    transform(doc, ret) {
      const walk = (obj) => {
        if (!obj || typeof obj !== 'object') return obj;
        if (obj.$numberDecimal !== undefined) return obj.$numberDecimal;
        if (Array.isArray(obj)) return obj.map(walk);
        for (const k of Object.keys(obj)) {
          if (obj[k] && typeof obj[k] === 'object') obj[k] = walk(obj[k]);
        }
        return obj;
      };
      return walk(ret);
    },
  });
});

const Branch = require('./Branch');
const User = require('./User');
const Member = require('./Member');
const Plan = require('./Plan');
const Subscription = require('./Subscription');
const Freeze = require('./Freeze');
const Payment = require('./Payment');
const Attendance = require('./Attendance');
const Notification = require('./Notification');
const AuditLog = require('./AuditLog');
const Counter = require('./Counter');

// Trainer modules
const TrainerAssignment = require('./TrainerAssignment');
const Session = require('./Session');
const TrainerAvailability = require('./TrainerAvailability');
const MemberGoal = require('./MemberGoal');
const MemberHealthInfo = require('./MemberHealthInfo');
const TrainerNote = require('./TrainerNote');
const Exercise = require('./Exercise');
const WorkoutPlan = require('./WorkoutPlan');
const PlanDay = require('./PlanDay');
const PlanExercise = require('./PlanExercise');
const MemberPlan = require('./MemberPlan');
const WorkoutLog = require('./WorkoutLog');

// Portal models
const Measurement   = require('./Measurement');
const Message       = require('./Message');
const MemberRequest = require('./MemberRequest');

module.exports = {
  Branch, User, Member, Plan, Subscription, Freeze, Payment, Attendance,
  Notification, AuditLog, Counter,
  // Trainer modules
  TrainerAssignment, Session, TrainerAvailability,
  MemberGoal, MemberHealthInfo, TrainerNote,
  Exercise, WorkoutPlan, PlanDay, PlanExercise, MemberPlan, WorkoutLog,
  // Portal modules
  Measurement, Message, MemberRequest,
};
