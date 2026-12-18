import { prisma } from "@/lib/portal/prisma";
import { formatWhen } from "@/lib/portal/dates";

type LessonNotice = {
  kind: "booked" | "cancelled";
  slotId: string;
  actorEmail: string;
  reopened?: boolean;
};

function line(label: string, value: string) {
  const trimmed = value.trim();
  return trimmed ? `${label}: ${trimmed}` : "";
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

  const from =
    process.env.RESEND_FROM_EMAIL || "So Smooth <bookings@sosmoothbaseball.com>";
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from,
      to: [coachEmail],
      reply_to: booking.parent.email,
      subject,
      text,
    }),
  });

  if (!response.ok) {
    const detail = await response.text();
    console.error("Lesson email failed", response.status, detail);
  }
}
