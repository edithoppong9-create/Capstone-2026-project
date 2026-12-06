
function toEvent(row) {
  if (!row) return undefined;

  return {
    id: row.id,
    title: row.title,
    city: row.city,
    venue: row.venue,
    startsAt: row.starts_at,
    organizerId: row.organizer_id,
    status: row.status,
    createdAt: row.created_at,
    ...(row.published_at && { publishedAt: row.published_at }),
  };
}

function toTier(row) {
  if (!row) return undefined;

  return {
    id: row.id,
    eventId: row.event_id,
    name: row.name,
    priceCents: row.price_cents,
    capacity: row.capacity,
    sold: row.sold,
  };
}

function toBooking(row) {
  if (!row) return undefined;

  return {
    id: row.id,
    reference: row.reference,
    eventId: row.event_id,
    tierId: row.tier_id,
    eventTitle: row.event_title,
    tierName: row.tier_name,
    quantity: row.quantity,
    totalCents: row.total_cents,
    userId: row.user_id,
    status: row.status,
    createdAt: row.created_at,
    refundAmountCents: row.refund_amount_cents ?? 0,
    ...(row.charge_id && { chargeId: row.charge_id }),
    ...(row.paid_at && { paidAt: row.paid_at }),
    ...(row.cancelled_at && { cancelledAt: row.cancelled_at }),
    ...(row.refunded_at && { refundedAt: row.refunded_at }),
    ...(row.checked_in_at && {checkedInAt: row.checked_in_at}),
  };
}

function toWaitlistEntry(row) {
  if (!row) return undefined;

  return {
    id: row.id,
    tierId: row.tier_id,
    userId: row.user_id,
    quantity: row.quantity,
    status: row.status,
    createdAt: row.created_at,
    ...(row.offered_at && { offeredAt: row.offered_at }),
    ...(row.offer_expires_at && {
      offerExpiresAt: row.offer_expires_at,
    }),
  };
}

function toUser(row) {
  if (!row) return undefined;

  return {
    id: row.id,
    name: row.name,
    email: row.email,
    role: row.role,
    passwordHash: row.password_hash,
  };
}

export function createSQLiteRepository(db) {
  function saveBooking(reference, expectedStatus, changes, checkStatus = true) {
    const existing = db.prepare(
      'SELECT * FROM bookings WHERE reference = ?'
    ).get(reference);

    if (!existing || (checkStatus && existing.status !== expectedStatus)) {
      return undefined;
    }

    const updated = {
      ...toBooking(existing),
      ...changes,
    };

    const statusCondition = checkStatus ? 'AND status = ?' : '';

    const result = db.prepare(`
      UPDATE bookings
      SET event_id = ?,
          tier_id = ?,
          event_title = ?,
          tier_name = ?,
          quantity = ?,
          total_cents = ?,
          user_id = ?,
          status = ?,
          created_at = ?,
          charge_id = ?,
          paid_at = ?,
          cancelled_at = ?,
          refund_amount_cents = ?,
          refunded_at = ?
      WHERE reference = ?
      ${statusCondition}
    `).run(
      updated.eventId,
      updated.tierId,
      updated.eventTitle,
      updated.tierName,
      updated.quantity,
      updated.totalCents,
      updated.userId,
      updated.status,
      updated.createdAt,
      updated.chargeId ?? null,
      updated.paidAt ?? null,
      updated.cancelledAt ?? null,
      updated.refundAmountCents ?? 0,
      updated.refundedAt ?? null,
      reference,
      ...(checkStatus ? [expectedStatus] : [])
    );

    if (result.changes === 0) return undefined;

    const saved = db.prepare(
      'SELECT * FROM bookings WHERE reference = ?'
    ).get(reference);

    return toBooking(saved);
  }

  function saveWaitlistEntry(id, expectedStatus, changes, checkStatus = true) {
    const existing = db.prepare(
      'SELECT * FROM waitlist_entries WHERE id = ?'
    ).get(id);

    if (!existing || (checkStatus && existing.status !== expectedStatus)) {
      return undefined;
    }

    const updated = {
      ...toWaitlistEntry(existing),
      ...changes,
    };

    const statusCondition = checkStatus ? 'AND status = ?' : '';

    const result = db.prepare(`
      UPDATE waitlist_entries
      SET tier_id = ?,
          user_id = ?,
          quantity = ?,
          status = ?,
          created_at = ?,
          offered_at = ?,
          offer_expires_at = ?
      WHERE id = ?
      ${statusCondition}
    `).run(
      updated.tierId,
      updated.userId,
      updated.quantity,
      updated.status,
      updated.createdAt,
      updated.offeredAt ?? null,
      updated.offerExpiresAt ?? null,
      id,
      ...(checkStatus ? [expectedStatus] : [])
    );

    if (result.changes === 0) return undefined;

    return toWaitlistEntry(
      db.prepare('SELECT * FROM waitlist_entries WHERE id = ?').get(id)
    );
  }

  return {
    async insertUser(user) {
      db.prepare(`
        INSERT INTO users (id, name, email, role, password_hash)
        VALUES (?, ?, ?, ?, ?)
      `).run(
        user.id,
        user.name,
        user.email,
        user.role,
        user.passwordHash
      );

      return user;
    },

    async findUserByEmail(email) {
      const row = db.prepare(
        'SELECT * FROM users WHERE email = ?'
      ).get(email);

      return toUser(row);
    },

    async findUserById(id) {
      const row = db.prepare(
        'SELECT * FROM users WHERE id = ?'
      ).get(id);

      return toUser(row);
    },

    async insertEvent(event) {
      db.prepare(`
        INSERT INTO events (
          id, title, city, venue, starts_at,
          organizer_id, status, created_at, published_at
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        event.id,
        event.title,
        event.city,
        event.venue,
        event.startsAt,
        event.organizerId,
        event.status,
        event.createdAt,
        event.publishedAt ?? null
      );

      return event;
    },

    async findEvent(id) {
      const row = db.prepare(
        'SELECT * FROM events WHERE id = ?'
      ).get(id);

      return toEvent(row);
    },

    async updateEvent(id, changes) {
      const existing = await this.findEvent(id);
      if (!existing) return undefined;

      const updated = { ...existing, ...changes };

      db.prepare(`
        UPDATE events
        SET title = ?,
            city = ?,
            venue = ?,
            starts_at = ?,
            organizer_id = ?,
            status = ?,
            created_at = ?,
            published_at = ?
        WHERE id = ?
      `).run(
        updated.title,
        updated.city,
        updated.venue,
        updated.startsAt,
        updated.organizerId,
        updated.status,
        updated.createdAt,
        updated.publishedAt ?? null,
        id
      );

      return updated;
    },

    async reserveSeats(id, quantity) {
      const result = db.prepare(`
        UPDATE ticket_tiers
        SET sold = sold + ?
        WHERE id = ?
          AND sold + ? <= capacity
      `).run(quantity, id, quantity);

      return result.changes > 0;
    },

    async listEvents() {
      const rows = db.prepare(
        'SELECT * FROM events'
      ).all();

      return rows.map(toEvent);
    },

    async insertTier(tier) {
      db.prepare(`
        INSERT INTO ticket_tiers (
          id, event_id, name, price_cents, capacity, sold
        )
        VALUES (?, ?, ?, ?, ?, ?)
      `).run(
        tier.id,
        tier.eventId,
        tier.name,
        tier.priceCents,
        tier.capacity,
        tier.sold
      );

      return tier;
    },

    async findTier(id) {
      const row = db.prepare(
        'SELECT * FROM ticket_tiers WHERE id = ?'
      ).get(id);

      return toTier(row);
    },

    async updateTier(id, changes) {
      const existing = await this.findTier(id);
      if (!existing) return undefined;

      const updated = { ...existing, ...changes };

      db.prepare(`
        UPDATE ticket_tiers
        SET event_id = ?,
            name = ?,
            price_cents = ?,
            capacity = ?,
            sold = ?
        WHERE id = ?
      `).run(
        updated.eventId,
        updated.name,
        updated.priceCents,
        updated.capacity,
        updated.sold,
        id
      );

      return updated;
    },

    async listTiersForEvent(eventId) {
      const rows = db.prepare(
        'SELECT * FROM ticket_tiers WHERE event_id = ?'
      ).all(eventId);

      return rows.map(toTier);
    },

    async insertBooking(booking) {
      db.prepare(`
        INSERT INTO bookings (
          id, reference, event_id, tier_id,
          event_title, tier_name, quantity,
          total_cents, user_id, status, created_at,
          charge_id, paid_at, cancelled_at,
          refund_amount_cents, refunded_at
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        booking.id,
        booking.reference,
        booking.eventId,
        booking.tierId,
        booking.eventTitle,
        booking.tierName,
        booking.quantity,
        booking.totalCents,
        booking.userId,
        booking.status,
        booking.createdAt,
        booking.chargeId ?? null,
        booking.paidAt ?? null,
        booking.cancelledAt ?? null,
        booking.refundAmountCents ?? 0,
        booking.refundedAt ?? null
      );

      return booking;
    },

    async findBookingByReference(reference) {
      const row = db.prepare(
        'SELECT * FROM bookings WHERE reference = ?'
      ).get(reference);

      return toBooking(row);
    },

    async listBookingsForUser(userId) {
      const rows = db.prepare(`
        SELECT * FROM bookings
        WHERE user_id = ?
        ORDER BY created_at DESC
      `).all(userId);

      return rows.map(toBooking);
    },

    async updateBooking(reference, changes) {
      return saveBooking(reference, null, changes, false);
    },

    async updateBookingIfStatus(reference, expectedStatus, changes) {
      return saveBooking(reference, expectedStatus, changes);
    },

    async checkInBooking(reference, checkedInAt) {
      const result = db.prepare(`
        UPDATE bookings
        SET status = 'checked_in',
        checked_in_at = ?
        WHERE reference = ?
        AND status = 'paid'
        `).run(checkedInAt, reference);
        
        if (result.changes === 0) {
          return undefined;
        }
        
        const row = db.prepare(
          'SELECT * FROM bookings WHERE reference = ?'
        ).get(reference);
        return toBooking(row);
      },

    async listExpiredPendingBookings(cutoff) {
      const rows = db.prepare(`
        SELECT * FROM bookings
        WHERE status = 'pending'
          AND created_at <= ?
        ORDER BY created_at ASC
      `).all(cutoff);

      return rows.map(toBooking);
    },

    async insertWaitlistEntry(entry) {
      db.prepare(`
        INSERT INTO waitlist_entries (
          id, tier_id, user_id, quantity, status,
          created_at, offered_at, offer_expires_at
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        entry.id,
        entry.tierId,
        entry.userId,
        entry.quantity,
        entry.status,
        entry.createdAt,
        entry.offeredAt ?? null,
        entry.offerExpiresAt ?? null
      );

      return entry;
    },

    async findWaitlistEntry(id) {
      const row = db.prepare(
        'SELECT * FROM waitlist_entries WHERE id = ?'
      ).get(id);

      return toWaitlistEntry(row);
    },

    async findActiveWaitlistEntry(tierId, userId) {
      const row = db.prepare(`
        SELECT * FROM waitlist_entries
        WHERE tier_id = ?
          AND user_id = ?
          AND status IN ('waiting', 'offered')
        LIMIT 1
      `).get(tierId, userId);

      return toWaitlistEntry(row);
    },

    async listWaitlistEntriesForTier(tierId) {
      const rows = db.prepare(`
        SELECT * FROM waitlist_entries
        WHERE tier_id = ?
        ORDER BY created_at ASC, id ASC
      `).all(tierId);

      return rows.map(toWaitlistEntry);
    },

    async listAllWaitlistEntries() {
      const rows = db.prepare(`
        SELECT * FROM waitlist_entries
        ORDER BY created_at ASC, id ASC
      `).all();

      return rows.map(toWaitlistEntry);
    },

    async updateWaitlistEntry(id, changes) {
      return saveWaitlistEntry(id, null, changes, false);
    },

    async updateWaitlistEntryIfStatus(id, expectedStatus, changes) {
      return saveWaitlistEntry(id, expectedStatus, changes);
    },
  };
}
