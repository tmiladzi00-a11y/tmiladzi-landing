-- When staff move an accepted booking to another date or time: when, by whom,
-- and where it was before ("2026-12-20 09:00"). Empty if it was never moved.
ALTER TABLE bookings ADD COLUMN rescheduled_at TEXT;
ALTER TABLE bookings ADD COLUMN rescheduled_by TEXT;
ALTER TABLE bookings ADD COLUMN rescheduled_from TEXT;
