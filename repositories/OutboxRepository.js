const EventEmitter = require("events");
const Outbox = require("../models/Outbox");

class OutboxRepository extends EventEmitter {
  async createOutboxEvent(
    { eventType, queueName, payload, options = {} },
    sessionOptions = {}
  ) {
    try {
      const outboxEvent = new Outbox({
        eventType,
        queueName,
        payload,
        options,
        status: "pending",
      });

      let savedEvent;
      if (sessionOptions.session) {
        savedEvent = await outboxEvent.save({
          session: sessionOptions.session,
        });
        // Don't emit here - transaction hasn't committed yet
        // Caller must emit after transaction commits
      } else {
        savedEvent = await outboxEvent.save();
        // Emit event for event-driven polling (non-transactional case)
        this.emit("outbox:created", savedEvent);
      }

      return savedEvent;
    } catch (error) {
      throw error;
    }
  }

  async findPendingEvents(limit = 100) {
    try {
      return await Outbox.find({ status: "pending" })
        .sort({ createdAt: 1 })
        .limit(limit)
        .lean({ virtuals: true });
    } catch (error) {
      throw error;
    }
  }

  async findAndLockNextPendingEvent() {
    try {
      return await Outbox.findOneAndUpdate(
        { status: "pending" },
        { status: "processing" },
        {
          sort: { createdAt: 1 },
          new: true,
        }
      ).lean({ virtuals: true });
    } catch (error) {
      throw error;
    }
  }

  async markAsProcessing(outboxId) {
    try {
      return await Outbox.findByIdAndUpdate(
        outboxId,
        { status: "processing" },
        { new: true }
      );
    } catch (error) {
      throw error;
    }
  }

  async markAsCompleted(outboxId) {
    try {
      return await Outbox.findByIdAndUpdate(
        outboxId,
        {
          status: "completed",
          processedAt: new Date(),
        },
        { new: true }
      );
    } catch (error) {
      throw error;
    }
  }

  async markAsFailed(outboxId, errorMessage) {
    try {
      return await Outbox.findByIdAndUpdate(
        outboxId,
        {
          $set: {
            status: "failed",
            error: errorMessage,
            processedAt: new Date(),
          },
          $inc: { retryCount: 1 },
        },
        { new: true }
      );
    } catch (error) {
      throw error;
    }
  }

  async resetToPending(outboxId) {
    try {
      return await Outbox.findByIdAndUpdate(
        outboxId,
        {
          status: "pending",
          $unset: { error: 1 },
        },
        { new: true }
      );
    } catch (error) {
      throw error;
    }
  }

  async deleteCompletedEvents(olderThanDays = 7) {
    try {
      const cutoffDate = new Date();
      cutoffDate.setDate(cutoffDate.getDate() - olderThanDays);

      return await Outbox.deleteMany({
        status: "completed",
        processedAt: { $lt: cutoffDate },
      });
    } catch (error) {
      throw error;
    }
  }
}

module.exports = OutboxRepository;
