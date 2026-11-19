import type { PrismaClient } from '../../api/src/generated/prisma/client';

export type VenueReportRow = { id: number; title: string; ticketsSold: number };

// Task 06. The first 50 events of a venue (by startsAt, then id) and how many tickets each sold.
// It works, but look at how many queries it sends. Make it send at most 2.
export async function venueReport(
  prisma: PrismaClient,
  venueId: number,
): Promise<VenueReportRow[]> {
  const events = await prisma.event.findMany({
    select: {
      id: true,
      title: true,
      _count: { select: { tickets: true } },
    },
    where: { venueId },
    orderBy: [{ startsAt: 'asc' }, { id: 'asc' }],
    take: 50,
  });

  return events.map((event) => ({
    id: event.id,
    title: event.title,
    ticketsSold: event._count.tickets,
  }));
}
