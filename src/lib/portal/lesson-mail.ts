import { prisma } from "@/lib/portal/prisma";
import { eventTypeLabel, formatRange, formatWhen } from "@/lib/portal/dates";

type LessonNotice = {
  kind: "booked" | "cancelled";
  slotId: string;
  actorEmail: string;
  reopened?: boolean;
};

const OFFICE_EMAIL = "sosmoothbaseball@gmail.com";

function line(label: string, value: string) {
  const trimmed = value.trim();
  return trimmed ? `${label}: ${trimmed}` : "";
}

function fromAddress() {
  return process.env.RESEND_FROM_EMAIL || "So Smooth <bookings@sosmoothbaseball.com>";
}

async function deliverEmail(
  label: string,
  message: { to: string; replyTo: string; subject: string; text: string },
) {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    console.error(`${label} email skipped: RESEND_API_KEY is not set.`);
    return;
  }

  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: fromAddress(),
      to: [message.to],
      reply_to: message.replyTo,
      subject: message.subject,
      text: message.text,
    }),
  });

  if (!response.ok) {
    const detail = await response.text();
    console.error(`${label} email failed`, response.status, detail);
  }
}

export async function notifyLessonChange(notice: LessonNotice) {
  try {
    await sendLessonChange(notice);
  } catch (error) {
    console.error("Lesson email failed", error);
  }
}

async function sendLessonChange(notice: LessonNotice) {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    console.error("Lesson email skipped: RESEND_API_KEY is not set.");
    return;
  }

  const booking = await prisma.booking.findUnique({
    where: { slotId: notice.slotId },
    include: {
      player: { select: { name: true, ageGroup: true } },
      parent: { select: { name: true, email: true, phone: true } },
      slot: {
        include: {
          coach: {
            select: {
              name: true,
              email: true,
              lessonSpec: { select: { location: true, price: true, length: true } },
            },
          },
        },
      },
    },
  });
  if (!booking) return;

  const coach = booking.slot.coach;
  const coachEmail = coach.email.trim();
  if (!coachEmail) return;
  if (coachEmail.toLowerCase() === notice.actorEmail.trim().toLowerCase()) return;

  const when = `${formatWhen(booking.slot.startsAt)} – ${formatWhen(booking.slot.endsAt)}`;
  const player = [booking.player.name, booking.player.ageGroup].filter(Boolean).join(" · ");
  const spec = coach.lessonSpec;
  const subject =
    notice.kind === "booked"
      ? `Lesson booked: ${booking.player.name}`
      : `Lesson cancelled: ${booking.player.name}`;
  const intro =
    notice.kind === "booked"
      ? "A private lesson was booked on your schedule."
      : "A private lesson on your schedule was cancelled.";
  const text = [
    intro,
    "",
    line("Player", player),
    line("Parent", booking.parent.name),
    line("Parent email", booking.parent.email),
    line("Parent phone", booking.parent.phone),
    line("When", when),
    line("Length", spec?.length || ""),
    line("Price", spec?.price || ""),
    line("Location", spec?.location || ""),
    line("Coach", coach.name),
    notice.kind === "cancelled"
      ? notice.reopened
        ? "The time is open for another booking."
        : "The time is no longer open."
      : "",
  ]
    .filter(Boolean)
    .join("\n");

  await deliverEmail("Lesson", {
    to: coachEmail,
    replyTo: booking.parent.email,
    subject,
    text,
  });
}

export async function notifyEventBooking(notice: {
  eventId: string;
  playerId: string;
  kind: "booked" | "cancelled";
}) {
  try {
    await sendEventBooking(notice);
  } catch (error) {
    console.error("Event email failed", error);
  }
}

async function sendEventBooking(notice: {
  eventId: string;
  playerId: string;
  kind: "booked" | "cancelled";
}) {
  const signup = await prisma.eventSignup.findUnique({
    where: { eventId_playerId: { eventId: notice.eventId, playerId: notice.playerId } },
    include: {
      player: { select: { name: true, ageGroup: true } },
      parent: { select: { name: true, email: true, phone: true } },
      event: {
        select: {
          type: true,
          title: true,
          description: true,
          location: true,
          price: true,
          startsAt: true,
          endsAt: true,
          capacity: true,
          createdBy: { select: { name: true } },
          _count: { select: { signups: { where: { status: "booked" } } } },
        },
      },
    },
  });
  if (!signup || signup.status !== notice.kind) return;
  if (signup.event.type !== "camp" && signup.event.type !== "clinic") return;

  const event = signup.event;
  const kind = eventTypeLabel(event.type);
  const player = [signup.player.name, signup.player.ageGroup].filter(Boolean).join(" · ");
  const spotsLeft = Math.max(event.capacity - event._count.signups, 0);
  const text = [
    notice.kind === "booked"
      ? `A player was booked for a ${kind.toLowerCase()}.`
      : `A ${kind.toLowerCase()} booking was cancelled.`,
    "",
    line("Event", event.title),
    line("Type", kind),
    line("Player", player),
    line("Parent", signup.parent.name),
    line("Parent email", signup.parent.email),
    line("Parent phone", signup.parent.phone),
    line("When", formatRange(event.startsAt, event.endsAt)),
    line("Location", event.location),
    line("Price", event.price),
    line("Posted by", event.createdBy.name),
    line("Spots left", String(spotsLeft)),
    line("Details", event.description),
  ]
    .filter(Boolean)
    .join("\n");

  await deliverEmail("Event", {
    to: OFFICE_EMAIL,
    replyTo: signup.parent.email,
    subject:
      notice.kind === "booked"
        ? `${kind} booked: ${signup.player.name}`
        : `${kind} cancelled: ${signup.player.name}`,
    text,
  });
}
