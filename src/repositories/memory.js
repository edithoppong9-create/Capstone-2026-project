
const copy = (record) =>
  record === undefined ? undefined : structuredClone(record);

export function createMemoryRepository() {
  const events = new Map();
  const tiers = new Map();
  const bookings = new Map();
  const waitlistEntries = new Map();

  return {
    async insertEvent(event) {
      events.set(event.id, copy(event));
      return copy(event);
    },

    async findEvent(id) {
      return copy(events.get(id));
    },

    async updateEvent(id, changes) {
      const existing = events.get(id);
      if (!existing) return undefined;

      const updated = { ...existing, ...copy(changes) };
      events.set(id, updated);
      return copy(updated);
    },

    async reserveSeats(id, quantity) {
      const existing = tiers.get(id);

      if (!existing || existing.sold + quantity > existing.capacity) {
        return false;
      }

      const updated = {
        ...existing,
        sold: existing.sold + quantity,
      };

      tiers.set(id, updated);
      return true;
    },

    async listEvents() {
      return [...events.values()].map(copy);
    },

    async insertTier(tier) {
      tiers.set(tier.id, copy(tier));
      return copy(tier);
    },

    async findTier(id) {
      return copy(tiers.get(id));
    },

    async updateTier(id, changes) {
      const existing = tiers.get(id);
      if (!existing) return undefined;

      const updated = { ...existing, ...copy(changes) };
      tiers.set(id, updated);
      return copy(updated);
    },

    async listTiersForEvent(eventId) {
      return [...tiers.values()]
        .filter((tier) => tier.eventId === eventId)
        .map(copy);
    },

    async insertBooking(booking) {
      bookings.set(booking.reference, copy(booking));
      return copy(booking);
    },

    async findBookingByReference(reference) {
      return copy(bookings.get(reference));
    },

    async listBookingsForUser(userId) {
      return [...bookings.values()]
        .filter((booking) => booking.userId === userId)
        .map(copy);
    },

    async updateBooking(reference, changes) {
      const existing = bookings.get(reference);
      if (!existing) return undefined;

      const updated = { ...existing, ...copy(changes) };
      bookings.set(reference, updated);
      return copy(updated);
    },

    async updateBookingIfStatus(reference, expectedStatus, changes) {
      const existing = bookings.get(reference);

      if (!existing || existing.status !== expectedStatus) {
        return undefined;
      }

      const updated = { ...existing, ...copy(changes) };
      bookings.set(reference, updated);
      return copy(updated);
    },    
    
    async checkInBooking(reference, checkedInAt) {
      const existing = bookings.get(reference);

      if (!existing || existing.status !== 'paid') {
        return undefined;
      }

      const updated = {
        ...existing,
        status: 'checked_in',
        checkedInAt,
      };

      bookings.set(reference, updated);
      return copy(updated);
    },

    async listExpiredPendingBookings(cutoff) {
      return [...bookings.values()]
        .filter(
          (booking) =>
            booking.status === 'pending' &&
            booking.createdAt <= cutoff
        )
        .map(copy);
    },

    async insertWaitlistEntry(entry) {
      waitlistEntries.set(entry.id, copy(entry));
      return copy(entry);
    },

    async findWaitlistEntry(id) {
      return copy(waitlistEntries.get(id));
    },

    async findActiveWaitlistEntry(tierId, userId) {
      const entry = [...waitlistEntries.values()].find(
        (item) =>
          item.tierId === tierId &&
          item.userId === userId &&
          ['waiting', 'offered'].includes(item.status)
      );

      return copy(entry);
    },

    async listWaitlistEntriesForTier(tierId) {
      return [...waitlistEntries.values()]
        .filter((entry) => entry.tierId === tierId)
        .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
        .map(copy);
    },

    async listAllWaitlistEntries() {
      return [...waitlistEntries.values()]
        .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
        .map(copy);
    },

    async updateWaitlistEntry(id, changes) {
      const existing = waitlistEntries.get(id);
      if (!existing) return undefined;

      const updated = { ...existing, ...copy(changes) };
      waitlistEntries.set(id, updated);
      return copy(updated);
    },

    async updateWaitlistEntryIfStatus(id, expectedStatus, changes) {
      const existing = waitlistEntries.get(id);

      if (!existing || existing.status !== expectedStatus) {
        return undefined;
      }

      const updated = { ...existing, ...copy(changes) };
      waitlistEntries.set(id, updated);
      return copy(updated);
    },
  };
}
