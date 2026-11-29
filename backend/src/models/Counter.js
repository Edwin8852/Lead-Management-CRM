const mongoose = require('mongoose');

const counterSchema = new mongoose.Schema(
  {
    _id: {
      type: String,
      required: true
    },
    seq: {
      type: Number,
      default: 0
    }
  },
  {
    versionKey: false
  }
);

/**
 * Atomically increments and returns the next sequence integer for a named counter.
 * Thread/concurrency safe via MongoDB single-document atomic $inc.
 */
counterSchema.statics.getNextSequence = async function (sequenceName) {
  const counter = await this.findOneAndUpdate(
    { _id: sequenceName },
    { $inc: { seq: 1 } },
    { new: true, upsert: true, setDefaultsOnInsert: true }
  );
  return counter.seq;
};

/**
 * Ensures the counter is at least minValue without ever decreasing an existing sequence.
 */
counterSchema.statics.syncMinSequence = async function (sequenceName, minValue = 0) {
  const counter = await this.findOneAndUpdate(
    { _id: sequenceName },
    { $max: { seq: minValue } },
    { new: true, upsert: true, setDefaultsOnInsert: true }
  );
  return counter.seq;
};

const formatUserCode = (sequenceNumber) => {
  return `USR-${String(sequenceNumber).padStart(4, '0')}`;
};

const Counter = mongoose.model('Counter', counterSchema);

module.exports = {
  Counter,
  formatUserCode
};
