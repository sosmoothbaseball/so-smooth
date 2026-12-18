import { timingSafeEqual } from "node:crypto";
import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/portal/prisma";
import {
  getWeeklyHours,
  minutesToTime,
  replaceWeeklyHours,
  syncCoachLessonSlots,
  clearUnbookedLessonSlots,
} from "@/lib/portal/availability";
import { LESSON_MINUTES, WEEKDAYS } from "@/lib/portal/hours";
import { eventTypeLabel, formatRange, parseDateTimeLocal } from "@/lib/portal/dates";
import { dayKey, initialsFromName, slugFromName } from "@/lib/lessons";
import { now } from "@/lib/portal/time";
import { notifyEventBooking, notifyLessonChange } from "@/lib/portal/lesson-mail";
import { isStaffRole, STAFF_ROLES } from "@/lib/portal/roles";
import { staffSlugForName } from "@/lib/staff";

type ApiCoach = {
  id: string;
  name: string;
  email: string;
  role: string;
  offersLessons: boolean;
};

const DAY_INDEX: Record<string, number> = {
  sunday: 0,
  sun: 0,
  monday: 1,
  mon: 1,
  tuesday: 2,
  tue: 2,
  tues: 2,
  wednesday: 3,
  wed: 3,
  thursday: 4,
  thu: 4,
  thur: 4,
  thurs: 4,
  friday: 5,
  fri: 5,
  saturday: 6,
  sat: 6,
};

const ACTIONS = [
  {
    method: "GET",
    path: "/api/coach",
    does: "List every action, including the JSON each one expects.",
  },
  {
    method: "GET",
    path: "/api/coach/availability",
    does: "Read weekly hours and upcoming open lesson times.",
  },
  {
    method: "POST",
    path: "/api/coach/availability",
    does: "Replace the weekly lesson hours, then rebuild open times. Booked lessons stay. Private lessons must already be on. A same-day end like 5:00 after a 9:00 start is treated as 5:00 PM.",
    body: {
      days: ["monday", "tuesday", "wednesday", "thursday"],
      start: "09:00",
      end: "17:00",
    },
    also: "Or send days as objects when the hours differ: { days: [{ day: 'monday', start: '09:00', end: '17:00' }] }",
  },
  {
    method: "POST",
    path: "/api/coach/offering",
    does: "Turn private lessons on or off. Off hides this coach from the lessons page and removes open times.",
    body: { on: true },
  },
  {
    method: "POST",
    path: "/api/coach/days/clear",
    does: "Remove every open lesson time on one Pacific date. Booked lessons on that date stay.",
    body: { date: "2026-12-22" },
  },
  {
    method: "POST",
    path: "/api/coach/slots/remove",
    does: "Remove one open lesson time. Use the id from availability. Booked times cannot be removed this way.",
    body: { slotId: "slot id" },
  },
  {
    method: "GET",
    path: "/api/coach/bookings",
    does: "List upcoming booked lessons with the player, parent, and time.",
  },
  {
    method: "POST",
    path: "/api/coach/bookings/cancel",
    does: "Cancel one booked lesson. Send bookingId, or the player name and an optional Pacific date. The time reopens when lessons are still being offered.",
    body: { bookingId: "booking id" },
    also: "{ player: 'Jordan', date: '2026-12-22' }",
  },
  {
    method: "GET",
    path: "/api/coach/events",
    does: "List this coach's upcoming camps, clinics, and tryouts, including who is signed up.",
  },
  {
    method: "POST",
    path: "/api/coach/events",
    does: "Create a camp, clinic, or tryout. Times are Pacific, like 2026-12-22T09:00.",
    body: {
      type: "clinic",
      title: "Hitting clinic",
      description: "",
      location: "Laguna Beach",
      startsAt: "2026-12-22T09:00",
      endsAt: "2026-12-22T12:00",
      capacity: 12,
      price: "$75",
    },
  },
  {
    method: "POST",
    path: "/api/coach/events/update",
    does: "Change one of this coach's events. Send eventId and only the fields that change.",
    body: { eventId: "event id", price: "$80" },
  },
  {
    method: "POST",
    path: "/api/coach/events/cancel",
    does: "Cancel one of this coach's events. An event with no signups is removed. An event that already has players is marked cancelled.",
    body: { eventId: "event id" },
  },
  {
    method: "POST",
    path: "/api/coach/signups/cancel",
    does: "Remove one player from this coach's camp or clinic. Send signupId, or the player and event title.",
    body: { signupId: "signup id" },
    also: "{ player: 'Jordan', event: 'Hitting clinic' }",
  },
  {
    method: "GET",
    path: "/api/coach/lesson-details",
    does: "Read the price, title, and location shown on the lessons page. Lessons are 60 minutes.",
  },
  {
    method: "POST",
    path: "/api/coach/lesson-details",
    does: "Update the lesson card. Send only the fields that change.",
    body: { title: "Coach", price: "$80", location: "Laguna Beach" },
  },
] as const;

function json(body: unknown, status = 200) {
  return NextResponse.json(body, { status });
}

function fail(error: string, status = 400, extra?: Record<string, unknown>) {
  return json({ ok: false, error, ...extra }, status);
}

function text(body: Record<string, unknown>, key: string) {
  const value = body[key];
  return typeof value === "string" ? value.trim() : "";
}

function tokenMatches(provided: string, expected: string) {
  const left = Buffer.from(provided);
  const right = Buffer.from(expected);
  if (left.length !== right.length) return false;
  return timingSafeEqual(left, right);
}

function readToken(request: Request) {
  const header = request.headers.get("authorization") || "";
  const bearer = /^Bearer\s+(\S.+)$/i.exec(header);
  if (bearer) return bearer[1].trim();
  return (request.headers.get("x-api-key") || "").trim();
}

async function loadCoach(): Promise<ApiCoach | null> {
  const email = process.env.COACH_API_EMAIL?.trim().toLowerCase();
  if (email) {
    const coach = await prisma.profile.findUnique({ where: { email } });
    if (!coach || !isStaffRole(coach.role)) return null;
    return coach;
  }

  const matches = await prisma.profile.findMany({
    where: {
      role: { in: [...STAFF_ROLES] },
      name: { equals: "Carlos Vega", mode: "insensitive" },
    },
    select: { id: true, name: true, email: true, role: true, offersLessons: true },
  });
  return matches.length === 1 ? matches[0] : null;
}

async function authorize(request: Request) {
  const expected = process.env.COACH_API_TOKEN?.trim() || "";
  if (!expected) return fail("Coach API is not configured.", 503);
  const provided = readToken(request);
  if (!provided || !tokenMatches(provided, expected)) return fail("Unauthorized.", 401);

  const coach = await loadCoach();
  if (!coach) {
    return fail(
      "The coach account for this API was not found. Set COACH_API_EMAIL to that coach's portal email.",
      503,
    );
  }
  return coach;
}

async function readBody(request: Request) {
  if (request.method === "GET" || request.method === "HEAD") return {} as Record<string, unknown>;
  const raw = await request.text();
  if (!raw.trim()) return {} as Record<string, unknown>;
  if (raw.length > 20_000) return fail("That request is too large.");
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return fail("Send a JSON object.");
    }
    return parsed as Record<string, unknown>;
  } catch {
    return fail("That was not valid JSON.");
  }
}

function weekdayName(weekday: number) {
  return WEEKDAYS.find((day) => day.id === weekday)?.label || String(weekday);
}

function parseClock(value: string) {
  const raw = value.trim().toLowerCase().replace(/\s+/g, "");
  const ampm = /^(\d{1,2})(?::(\d{2}))?(am|pm)$/.exec(raw);
  if (ampm) {
    let hours = Number(ampm[1]);
    const minutes = Number(ampm[2] ?? "0");
    if (hours < 1 || hours > 12 || minutes > 59) return null;
    if (ampm[3] === "am") hours = hours === 12 ? 0 : hours;
    else hours = hours === 12 ? 12 : hours + 12;
    return hours * 60 + minutes;
  }
  const simple = /^(\d{1,2})(?::(\d{2}))?$/.exec(raw);
  if (!simple) return null;
  const hours = Number(simple[1]);
  const minutes = Number(simple[2] ?? "0");
  if (hours > 23 || minutes > 59) return null;
  return hours * 60 + minutes;
}

function parseDayRules(body: Record<string, unknown>) {
  const days = body.days;
  if (!Array.isArray(days) || days.length === 0) return "Name at least one day.";

  const rules: { weekday: number; startMinutes: number; endMinutes: number }[] = [];
  const seen = new Set<number>();

  if (days.every((day) => typeof day === "string")) {
    const start = parseClock(text(body, "start"));
    let end = parseClock(text(body, "end"));
    if (start == null || end == null) return "Send a start and end time, like 09:00 and 17:00.";
    if (end <= start && end + 12 * 60 > start) end += 12 * 60;
    if (end <= start) return "End time must be after the start.";
    if (end - start < LESSON_MINUTES) return "Each day needs at least 60 minutes.";
    for (const day of days) {
      const weekday = DAY_INDEX[String(day).trim().toLowerCase()];
      if (weekday == null) return `"${String(day)}" is not a day.`;
      if (seen.has(weekday)) return `${weekdayName(weekday)} is listed twice.`;
      seen.add(weekday);
      rules.push({ weekday, startMinutes: start, endMinutes: end });
    }
    return rules;
  }

  for (const entry of days) {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) {
      return "Each day needs a name, start, and end.";
    }
    const record = entry as Record<string, unknown>;
    const weekday = DAY_INDEX[text(record, "day").toLowerCase()];
    if (weekday == null) return `"${text(record, "day")}" is not a day.`;
    if (seen.has(weekday)) return `${weekdayName(weekday)} is listed twice.`;
    const start = parseClock(text(record, "start"));
    let end = parseClock(text(record, "end"));
    if (start == null || end == null) return `Send a start and end for ${weekdayName(weekday)}.`;
    if (end <= start && end + 12 * 60 > start) end += 12 * 60;
    if (end <= start) return `${weekdayName(weekday)} ends before it starts.`;
    if (end - start < LESSON_MINUTES) return `${weekdayName(weekday)} needs at least 60 minutes.`;
    seen.add(weekday);
    rules.push({ weekday, startMinutes: start, endMinutes: end });
  }
  return rules;
}

function namesMatch(name: string, query: string) {
  const left = name.trim().toLowerCase();
  const right = query.trim().toLowerCase();
  if (!left || !right) return false;
  return left === right || left.includes(right);
}

function isDateKey(value: string) {
  return /^\d{4}-\d{2}-\d{2}$/.test(value);
}

function refreshLessons() {
  revalidatePath("/lessons");
  revalidatePath("/portal/coach");
  revalidatePath("/portal/parent");
}

function refreshEvents() {
  revalidatePath("/events");
  revalidatePath("/portal/coach/events");
  revalidatePath("/portal/parent");
  revalidatePath("/calendar");
  revalidatePath("/portal/coach/calendar");
}

function refreshProfiles() {
  revalidatePath("/portal/coach/profile");
  revalidatePath("/lessons");
}

function hoursPayload(
  hours: { weekday: number; startMinutes: number; endMinutes: number }[],
) {
  return hours.map((hour) => ({
    day: weekdayName(hour.weekday),
    start: minutesToTime(hour.startMinutes),
    end: minutesToTime(hour.endMinutes),
  }));
}

async function openTimes(coachId: string) {
  const slots = await prisma.lessonSlot.findMany({
    where: { coachId, status: "open", startsAt: { gt: now() } },
    select: { id: true, startsAt: true, endsAt: true },
    orderBy: { startsAt: "asc" },
  });
  return slots.map((slot) => ({
    id: slot.id,
    when: formatRange(slot.startsAt, slot.endsAt),
    startsAt: slot.startsAt.toISOString(),
    endsAt: slot.endsAt.toISOString(),
  }));
}

async function getAvailability(coach: ApiCoach) {
  if (coach.offersLessons) await syncCoachLessonSlots(coach.id);
  const hours = await getWeeklyHours(coach.id);
  const times = await openTimes(coach.id);
  return json({
    ok: true,
    coach: coach.name,
    offersLessons: coach.offersLessons,
    hours: hoursPayload(hours),
    openTimes: times,
  });
}

async function setAvailability(coach: ApiCoach, body: Record<string, unknown>) {
  if (!coach.offersLessons) {
    return fail("Private lessons are off. Turn them on, then set the hours.");
  }
  const rules = parseDayRules(body);
  if (typeof rules === "string") return fail(rules);
  await replaceWeeklyHours(coach.id, rules);
  await syncCoachLessonSlots(coach.id, { replaceOpen: true });
  refreshLessons();
  const times = await openTimes(coach.id);
  return json({
    ok: true,
    coach: coach.name,
    hours: hoursPayload(rules),
    openTimes: times,
  });
}

async function setOffering(coach: ApiCoach, body: Record<string, unknown>) {
  if (typeof body.on !== "boolean") return fail('Send { "on": true } or { "on": false }.');
  await prisma.profile.update({
    where: { id: coach.id },
    data: { offersLessons: body.on },
  });
  if (body.on) await syncCoachLessonSlots(coach.id, { replaceOpen: true });
  else await clearUnbookedLessonSlots(coach.id);
  refreshLessons();
  return json({ ok: true, coach: coach.name, offersLessons: body.on });
}

async function clearDay(coach: ApiCoach, body: Record<string, unknown>) {
  const date = text(body, "date");
  if (!isDateKey(date)) return fail("Send a date like 2026-12-22.");
  const slots = await prisma.lessonSlot.findMany({
    where: { coachId: coach.id, status: "open", startsAt: { gt: now() } },
    select: { id: true, startsAt: true },
  });
  const ids = slots.filter((slot) => dayKey(slot.startsAt) === date).map((slot) => slot.id);
  if (ids.length === 0) {
    const booked = await prisma.lessonSlot.findMany({
      where: { coachId: coach.id, status: "booked", startsAt: { gt: now() } },
      select: { startsAt: true },
    });
    if (booked.some((slot) => dayKey(slot.startsAt) === date)) {
      return fail("Booked lessons stay on that day. Cancel those first.");
    }
    return fail("No open times left on that day.");
  }
  await prisma.lessonSlot.updateMany({
    where: { id: { in: ids }, coachId: coach.id, status: "open" },
    data: { status: "blocked" },
  });
  refreshLessons();
  return json({ ok: true, coach: coach.name, date, removed: ids.length });
}

async function removeSlot(coach: ApiCoach, body: Record<string, unknown>) {
  const slotId = text(body, "slotId");
  if (!slotId) return fail("Send slotId from the availability list.");
  const slot = await prisma.lessonSlot.findFirst({
    where: { id: slotId, coachId: coach.id },
    include: { booking: { select: { status: true } } },
  });
  if (!slot) return fail("That time is not on this schedule.");
  if (slot.status === "booked" || slot.booking?.status === "booked") {
    return fail("That time is booked. Cancel the lesson first.");
  }
  const result = await prisma.lessonSlot.updateMany({
    where: { id: slot.id, coachId: coach.id, status: "open", startsAt: { gt: now() } },
    data: { status: "blocked" },
  });
  if (result.count === 0) return fail("That time is already gone.");
  refreshLessons();
  return json({
    ok: true,
    coach: coach.name,
    removed: formatRange(slot.startsAt, slot.endsAt),
  });
}

function bookingSummary(booking: {
  id: string;
  player: { name: string; ageGroup: string };
  parent: { name: string; email: string; phone: string };
  slot: { startsAt: Date; endsAt: Date };
}) {
  return {
    id: booking.id,
    player: booking.player.name,
    ageGroup: booking.player.ageGroup,
    parent: booking.parent.name,
    parentEmail: booking.parent.email,
    parentPhone: booking.parent.phone,
    when: formatRange(booking.slot.startsAt, booking.slot.endsAt),
    date: dayKey(booking.slot.startsAt),
  };
}

async function listBookings(coach: ApiCoach) {
  const bookings = await prisma.booking.findMany({
    where: { status: "booked", slot: { coachId: coach.id, startsAt: { gte: now() } } },
    include: {
      player: { select: { name: true, ageGroup: true } },
      parent: { select: { name: true, email: true, phone: true } },
      slot: { select: { startsAt: true, endsAt: true } },
    },
    orderBy: { slot: { startsAt: "asc" } },
  });
  return json({ ok: true, coach: coach.name, bookings: bookings.map(bookingSummary) });
}

async function cancelBooking(coach: ApiCoach, body: Record<string, unknown>) {
  const bookingId = text(body, "bookingId");
  const include = {
    player: { select: { name: true, ageGroup: true } },
    parent: { select: { name: true, email: true, phone: true } },
    slot: {
      select: {
        id: true,
        startsAt: true,
        endsAt: true,
        coach: { select: { offersLessons: true } },
      },
    },
  } as const;

  const booking = bookingId
    ? await prisma.booking.findFirst({
        where: { id: bookingId, status: "booked", slot: { coachId: coach.id } },
        include,
      })
    : null;
  if (bookingId && !booking) return fail("That booking is not on this schedule.");

  let chosen = booking;
  if (!chosen) {
    const player = text(body, "player");
    const date = text(body, "date");
    if (player.length < 2) return fail("Send bookingId, or the player's name.");
    if (date && !isDateKey(date)) return fail("Send a date like 2026-12-22.");
    const rows = await prisma.booking.findMany({
      where: { status: "booked", slot: { coachId: coach.id, startsAt: { gt: now() } } },
      include,
      orderBy: { slot: { startsAt: "asc" } },
    });
    const matches = rows.filter((row) => {
      return namesMatch(row.player.name, player) && (!date || dayKey(row.slot.startsAt) === date);
    });
    if (matches.length === 0) return fail("No upcoming booking matches that player.");
    if (matches.length > 1) {
      return fail("More than one booking matches. Send bookingId.", 409, {
        matches: matches.map(bookingSummary),
      });
    }
    chosen = matches[0];
  }

  const stillUpcoming = chosen.slot.startsAt > now();
  const reopened = stillUpcoming && chosen.slot.coach.offersLessons;
  await prisma.$transaction([
    prisma.booking.update({ where: { id: chosen.id }, data: { status: "cancelled" } }),
    prisma.lessonSlot.update({
      where: { id: chosen.slot.id },
      data: { status: reopened ? "open" : stillUpcoming ? "blocked" : "closed" },
    }),
  ]);
  await notifyLessonChange({
    kind: "cancelled",
    slotId: chosen.slot.id,
    actorEmail: coach.email,
    reopened,
  });
  refreshLessons();
  return json({
    ok: true,
    coach: coach.name,
    cancelled: bookingSummary(chosen),
    reopened,
  });
}

const eventSelect = {
  id: true,
  type: true,
  title: true,
  description: true,
  location: true,
  price: true,
  capacity: true,
  status: true,
  startsAt: true,
  endsAt: true,
  signups: {
    where: { status: "booked" as const },
    select: {
      id: true,
      player: { select: { name: true, ageGroup: true } },
      parent: { select: { name: true, email: true, phone: true } },
    },
  },
} as const;

function eventSummary(event: {
  id: string;
  type: string;
  title: string;
  description: string;
  location: string;
  price: string;
  capacity: number;
  status: string;
  startsAt: Date;
  endsAt: Date;
  signups: {
    id: string;
    player: { name: string; ageGroup: string };
    parent: { name: string; email: string; phone: string };
  }[];
}) {
  return {
    id: event.id,
    type: event.type,
    label: eventTypeLabel(event.type),
    title: event.title,
    description: event.description,
    location: event.location,
    price: event.price,
    capacity: event.capacity,
    status: event.status,
    spotsLeft: Math.max(event.capacity - event.signups.length, 0),
    when: formatRange(event.startsAt, event.endsAt),
    signups: event.signups.map((signup) => ({
      id: signup.id,
      player: signup.player.name,
      ageGroup: signup.player.ageGroup,
      parent: signup.parent.name,
      parentEmail: signup.parent.email,
      parentPhone: signup.parent.phone,
    })),
  };
}

async function listEvents(coach: ApiCoach) {
  const events = await prisma.upcomingEvent.findMany({
    where: { createdById: coach.id, status: { not: "cancelled" }, endsAt: { gte: now() } },
    select: eventSelect,
    orderBy: { startsAt: "asc" },
  });
  return json({ ok: true, coach: coach.name, events: events.map(eventSummary) });
}

function eventType(type: string) {
  const value = type.trim().toLowerCase();
  return value === "camp" || value === "clinic" || value === "tryout" ? value : "";
}

function readEventWrite(body: Record<string, unknown>, existing?: {
  type: string;
  title: string;
  description: string;
  location: string;
  price: string;
  capacity: number;
  startsAt: Date;
  endsAt: Date;
}) {
  const type = text(body, "type") ? eventType(text(body, "type")) : existing?.type || "clinic";
  if (!type) return "Type must be camp, clinic, or tryout.";
  const title = text(body, "title") || existing?.title || "";
  if (!title) return "Give the event a title.";
  const description = text(body, "description") || existing?.description || "";
  const location = text(body, "location") || existing?.location || "";
  const price = text(body, "price") || existing?.price || "$75";
  if (price.length > 24) return "Keep the price short, like $75 or Free.";
  const capacityValue = body.capacity == null || body.capacity === ""
    ? existing?.capacity ?? 12
    : Number(body.capacity);
  if (!Number.isFinite(capacityValue) || capacityValue < 1 || capacityValue > 200) {
    return "Capacity needs to be between 1 and 200.";
  }
  const startsAt = text(body, "startsAt")
    ? parseDateTimeLocal(text(body, "startsAt"))
    : existing?.startsAt || null;
  const endsAt = text(body, "endsAt")
    ? parseDateTimeLocal(text(body, "endsAt"))
    : existing?.endsAt || null;
  if (!startsAt || !endsAt) return "Send startsAt and endsAt in Pacific time, like 2026-12-22T09:00.";
  if (endsAt <= startsAt) return "End time must be after the start.";
  return {
    type,
    title,
    description,
    location,
    price,
    capacity: Math.round(capacityValue),
    startsAt,
    endsAt,
  };
}

async function createEvent(coach: ApiCoach, body: Record<string, unknown>) {
  const fields = readEventWrite(body);
  if (typeof fields === "string") return fail(fields);
  if (fields.startsAt <= now()) return fail("That start time already passed.");
  const event = await prisma.upcomingEvent.create({
    data: { ...fields, createdById: coach.id },
    select: eventSelect,
  });
  refreshEvents();
  return json({ ok: true, coach: coach.name, event: eventSummary(event) });
}

async function updateEvent(coach: ApiCoach, body: Record<string, unknown>) {
  const eventId = text(body, "eventId");
  if (!eventId) return fail("Send eventId.");
  const keys = ["type", "title", "description", "location", "price", "capacity", "startsAt", "endsAt"];
  if (!keys.some((key) => body[key] != null && body[key] !== "")) {
    return fail("Send at least one field to change.");
  }
  const existing = await prisma.upcomingEvent.findFirst({
    where: { id: eventId, createdById: coach.id, status: { not: "cancelled" } },
    include: { _count: { select: { signups: { where: { status: "booked" } } } } },
  });
  if (!existing) return fail("That event is not on this coach's list.");
  const fields = readEventWrite(body, existing);
  if (typeof fields === "string") return fail(fields);
  const startChanged = fields.startsAt.getTime() !== existing.startsAt.getTime();
  if (startChanged && fields.startsAt <= now()) return fail("That start time already passed.");
  if (fields.capacity < existing._count.signups) {
    return fail(`Capacity cannot be below the ${existing._count.signups} already booked.`);
  }
  const event = await prisma.upcomingEvent.update({
    where: { id: existing.id },
    data: fields,
    select: eventSelect,
  });
  refreshEvents();
  return json({ ok: true, coach: coach.name, event: eventSummary(event) });
}

async function cancelEvent(coach: ApiCoach, body: Record<string, unknown>) {
  const eventId = text(body, "eventId");
  if (!eventId) return fail("Send eventId.");
  const event = await prisma.upcomingEvent.findFirst({
    where: { id: eventId, createdById: coach.id },
    include: { _count: { select: { signups: { where: { status: "booked" } } } } },
  });
  if (!event || event.status === "cancelled") return fail("That event is already gone.");
  if (event._count.signups === 0) {
    await prisma.upcomingEvent.delete({ where: { id: event.id } });
    refreshEvents();
    return json({ ok: true, coach: coach.name, eventId, removed: true });
  }
  await prisma.upcomingEvent.update({
    where: { id: event.id },
    data: { status: "cancelled" },
  });
  refreshEvents();
  return json({ ok: true, coach: coach.name, eventId, cancelled: true, signups: event._count.signups });
}

async function cancelSignup(coach: ApiCoach, body: Record<string, unknown>) {
  const signupId = text(body, "signupId");
  const include = {
    player: { select: { name: true, ageGroup: true } },
    parent: { select: { name: true, email: true, phone: true } },
    event: { select: { id: true, title: true, type: true, endsAt: true, createdById: true } },
  } as const;

  let signup = signupId
    ? await prisma.eventSignup.findFirst({
        where: {
          id: signupId,
          status: "booked",
          event: { createdById: coach.id },
        },
        include,
      })
    : null;
  if (signupId && !signup) return fail("That signup is not on this coach's events.");

  if (!signup) {
    const player = text(body, "player");
    const eventTitle = text(body, "event");
    if (player.length < 2) return fail("Send signupId, or the player's name.");
    const rows = await prisma.eventSignup.findMany({
      where: {
        status: "booked",
        event: { createdById: coach.id, endsAt: { gt: now() }, status: { not: "cancelled" } },
      },
      include,
    });
    const matches = rows.filter((row) => {
      const playerOk = namesMatch(row.player.name, player);
      const eventOk = !eventTitle || namesMatch(row.event.title, eventTitle);
      return playerOk && eventOk;
    });
    if (matches.length === 0) return fail("No signup matches that player.");
    if (matches.length > 1) {
      return fail("More than one signup matches. Send signupId.", 409, {
        matches: matches.map((row) => ({
          id: row.id,
          player: row.player.name,
          event: row.event.title,
        })),
      });
    }
    signup = matches[0];
  }

  if (signup.event.endsAt <= now()) return fail("That event already ended.");
  await prisma.eventSignup.update({ where: { id: signup.id }, data: { status: "cancelled" } });
  await notifyEventBooking({
    eventId: signup.event.id,
    playerId: signup.playerId,
    kind: "cancelled",
  });
  refreshEvents();
  return json({
    ok: true,
    coach: coach.name,
    cancelled: {
      id: signup.id,
      player: signup.player.name,
      event: signup.event.title,
      type: eventTypeLabel(signup.event.type),
    },
  });
}

async function getLessonDetails(coach: ApiCoach) {
  const spec = await prisma.lessonSpec.findUnique({ where: { coachId: coach.id } });
  return json({
    ok: true,
    coach: coach.name,
    offersLessons: coach.offersLessons,
    title: spec?.title || "Coach",
    length: "60 min",
    price: spec?.price || "$75",
    location: spec?.location || "Laguna Beach",
  });
}

async function updateLessonDetails(coach: ApiCoach, body: Record<string, unknown>) {
  const current = await prisma.lessonSpec.findUnique({ where: { coachId: coach.id } });
  const title = text(body, "title") || current?.title || "Coach";
  const price = text(body, "price") || current?.price || "$75";
  const location = text(body, "location") || current?.location || "Laguna Beach";
  if (price.length > 24) return fail("Keep the price short, like $75 or Free.");
  const slug = current?.slug || staffSlugForName(coach.name) || slugFromName(coach.name);
  const initials = current?.initials || initialsFromName(coach.name) || "SS";
  if (!slug) return fail("This coach needs a lesson-card link before the details can be saved.");
  const taken = await prisma.lessonSpec.findFirst({
    where: { slug, NOT: { coachId: coach.id } },
  });
  if (taken) return fail("That staff bio is already linked to another coach.");
  await prisma.lessonSpec.upsert({
    where: { coachId: coach.id },
    create: {
      coachId: coach.id,
      slug,
      initials,
      title,
      length: "60 min",
      price,
      location,
    },
    update: { title, price, location },
  });
  refreshProfiles();
  return json({
    ok: true,
    coach: coach.name,
    title,
    length: "60 min",
    price,
    location,
  });
}

export async function handleCoachApi(request: Request, path: string[] = []) {
  const auth = await authorize(request);
  if (auth instanceof NextResponse) return auth;
  const coach = auth;

  let body: Record<string, unknown> = {};
  if (request.method !== "GET" && request.method !== "HEAD") {
    const parsed = await readBody(request);
    if (parsed instanceof NextResponse) return parsed;
    body = parsed;
  }

  const key = path.map((part) => decodeURIComponent(part)).join("/");
  const method = request.method.toUpperCase();

  try {
    if (key === "" && method === "GET") {
      return json({ ok: true, coach: coach.name, actions: ACTIONS });
    }
    if (key === "availability" && method === "GET") return getAvailability(coach);
    if (key === "availability" && (method === "POST" || method === "PUT")) {
      return setAvailability(coach, body);
    }
    if (key === "offering" && method === "POST") return setOffering(coach, body);
    if (key === "days/clear" && method === "POST") return clearDay(coach, body);
    if (key === "slots/remove" && method === "POST") return removeSlot(coach, body);
    if (key === "bookings" && method === "GET") return listBookings(coach);
    if (key === "bookings/cancel" && method === "POST") return cancelBooking(coach, body);
    if (key === "events" && method === "GET") return listEvents(coach);
    if (key === "events" && method === "POST") return createEvent(coach, body);
    if (key === "events/update" && (method === "POST" || method === "PATCH")) {
      return updateEvent(coach, body);
    }
    if (key === "events/cancel" && method === "POST") return cancelEvent(coach, body);
    if (key === "signups/cancel" && method === "POST") return cancelSignup(coach, body);
    if (key === "lesson-details" && method === "GET") return getLessonDetails(coach);
    if (key === "lesson-details" && (method === "POST" || method === "PATCH")) {
      return updateLessonDetails(coach, body);
    }
    return fail("That action does not exist. GET /api/coach lists them.", 404);
  } catch (error) {
    console.error("Coach API failed", error);
    return fail("Something went wrong.", 500);
  }
}
